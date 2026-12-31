import { Chess } from 'chess.js';
import { q, tx, enqueueAnalysis } from '../infra.js';
import { inflate, update } from './glicko2.js';

export const TC = { bullet: [60e3, 0], blitz: [180e3, 2e3], rapid: [600e3, 0], classical: [1800e3, 0], correspondence: [3 * 86400e3, 0] };
export const clients = new Map(); // userId -> Set<ws>
export const send = (userId, msg) => clients.get(userId)?.forEach(ws => ws.send(JSON.stringify(msg)));
const locks = new Map(), timers = new Map(), offers = new Map(); // один инстанс
function lock(id, fn) {
  const run = (locks.get(id) ?? Promise.resolve()).then(fn);
  const tail = run.catch(() => {}).finally(() => locks.get(id) === tail && locks.delete(id));
  locks.set(id, tail);
  return run;
}
async function load(id) {
  const [g] = await q('select g.*, w.name as white_name, b.name as black_name from games g join users w on w.id=g.white_id join users b on b.id=g.black_id where g.id=$1', [id]);
  if (!g) return {};
  const moves = await q('select san from moves where game_id=$1 order by ply', [id]);
  const chess = new Chess();
  moves.forEach(m => chess.move(m.san));
  const left = Number(chess.turn() === 'w' ? g.white_ms : g.black_ms) - (Date.now() - g.turn_started_at);
  return { g, chess, left };
}
const state = ({ g, chess }) => ({ type: 'state', gameId: g.id, fen: chess.fen(), moves: chess.history(), white: g.white_id, black: g.black_id, whiteName: g.white_name, blackName: g.black_name,
  whiteMs: Number(g.white_ms), blackMs: Number(g.black_ms), turnStartedAt: g.turn_started_at, status: g.status, result: g.result, reason: g.reason });
function broadcast(s) { const m = state(s); send(s.g.white_id, m); send(s.g.black_id, m); }
export function arm(id, ms) {
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => lock(id, async () => {
    const s = await load(id);
    if (s.g?.status !== 'active') return;
    if (s.left > 0) return arm(id, s.left);
    // Упрощение MVP: флаг = поражение, даже если у соперника нет материала для мата
    await finish(id, s.chess.turn() === 'w' ? '0-1' : '1-0', 'timeout');
  }).catch(console.error), Math.max(0, ms)));
}
async function finish(id, result, reason) {
  await tx(async c => {
    const { rows: [g] } = await c.query("update games set status='finished',result=$2,reason=$3,ended_at=now() where id=$1 and status='active' returning *", [id, result, reason]);
    if (!g || g.time_control === 'correspondence') return;
    const { rows } = await c.query('select * from ratings where time_control=$1 and user_id in($2,$3) order by user_id for update', [g.time_control, g.white_id, g.black_id]);
    const players = rows.map(r => ({ ...r, rd: inflate(r, r.updated_at) }));
    const white = result === '1-0' ? 1 : result === '0-1' ? 0 : 0.5;
    for (const p of players) {
      const o = players.find(x => x !== p), score = p.user_id === g.white_id ? white : 1 - white;
      const n = update(p, o, score);
      await c.query('update ratings set rating=$3,rd=$4,volatility=$5,games_count=games_count+1,updated_at=now() where user_id=$1 and time_control=$2', [p.user_id, g.time_control, n.rating, n.rd, n.volatility]);
      await c.query('insert into rating_history(user_id,time_control,rating,rd,result,opponent_id) values($1,$2,$3,$4,$5,$6)', [p.user_id, g.time_control, n.rating, n.rd, score, o.user_id]);
    }
  });
  clearTimeout(timers.get(id)); timers.delete(id); offers.delete(id);
  broadcast(await load(id));
  await enqueueAnalysis(id);
}
export async function createGame(a, b, tc) {
  const [w, bl] = Math.random() < 0.5 ? [a, b] : [b, a];
  const [g] = await q('insert into games(white_id,black_id,time_control,white_ms,black_ms) values($1,$2,$3,$4,$4) returning id', [w, bl, tc, TC[tc][0]]);
  arm(g.id, TC[tc][0]);
  broadcast(await load(g.id));
}
// Все действия игрока: join / move / resign
export const act = (userId, { type, gameId, from, to, promotion }) => lock(gameId, async () => {
  const s = await load(gameId), { g, chess } = s;
  if (!g || ![g.white_id, g.black_id].includes(userId)) throw new Error('Партия недоступна');
  const rival = userId === g.white_id ? g.black_id : g.white_id;
  if (type === 'join') {
    send(userId, state(s));
    if (offers.get(gameId) === rival) send(userId, { type: 'draw_offer', gameId });
    return;
  }
  if (g.status !== 'active') throw new Error('Партия окончена');
  if (type === 'resign') return finish(gameId, userId === g.white_id ? '0-1' : '1-0', 'resign');
  if (type === 'offer_draw' && !offers.has(gameId)) { offers.set(gameId, userId); return send(rival, { type: 'draw_offer', gameId }); }
  if (type === 'draw_accept') return offers.get(gameId) === rival && finish(gameId, '1/2-1/2', 'agreement');
  if (type === 'draw_decline' && offers.get(gameId) === rival) { offers.delete(gameId); return send(rival, { type: 'draw_declined', gameId }); }
  if (type !== 'move') return;
  const color = chess.turn();
  if (userId !== (color === 'w' ? g.white_id : g.black_id)) throw new Error('Сейчас не ваш ход');
  if (s.left <= 0) return finish(gameId, color === 'w' ? '0-1' : '1-0', 'timeout');
  const m = chess.move({ from, to, promotion: promotion || 'q' }); // бросает ошибку на нелегальном ходе
  if (offers.get(gameId) === rival) { offers.delete(gameId); send(rival, { type: 'draw_declined', gameId }); }
  const [base, inc] = TC[g.time_control];
  const clock = g.time_control === 'correspondence' ? base : Math.round(s.left + inc);
  await tx(async c => {
    await c.query('insert into moves values($1,$2,$3,$4,$5)', [gameId, chess.history().length, m.san, m.lan, clock]);
    await c.query(`update games set ${color === 'w' ? 'white_ms' : 'black_ms'}=$2, turn_started_at=now() where id=$1`, [gameId, clock]);
  });
  if (chess.isCheckmate()) return finish(gameId, color === 'w' ? '1-0' : '0-1', 'checkmate');
  if (chess.isDraw()) return finish(gameId, '1/2-1/2', 'draw');
  const next = await load(gameId);
  arm(gameId, next.left);
  broadcast(next);
});
export async function restoreTimers() {
  for (const { id } of await q("select id from games where status='active'")) arm(id, 0);
}
