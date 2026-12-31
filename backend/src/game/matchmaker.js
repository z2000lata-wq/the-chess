import { q, redis } from '../infra.js';
import { inflate } from './glicko2.js';
import { TC, createGame, send } from './service.js';

const waiting = new Map(); // userId -> {tc,rating,rd,since,offerAt}
let timer, busy = false;
const OFFER_MS = 25000;
const key = tc => `mm:${tc}`;
export async function leave(userId) {
  const p = waiting.get(userId);
  if (!p) return;
  waiting.delete(userId);
  await redis.zrem(key(p.tc), userId);
}
export async function join(userId, tc) {
  if (!Object.hasOwn(TC, tc)) throw new Error('Неизвестный контроль времени');
  await leave(userId);
  const [r] = await q('select * from ratings where user_id=$1 and time_control=$2', [userId, tc === 'correspondence' ? 'classical' : tc]);
  const p = { tc, rating: r.rating, rd: inflate(r, r.updated_at), since: Date.now(), offerAt: Date.now() + OFFER_MS };
  waiting.set(userId, p);
  await redis.zadd(key(tc), p.rating, userId);
  timer ??= setInterval(tick, 1000);
}
const span = p => Math.min(400, 50 + (Date.now() - p.since) / 1000 * 12 + Math.max(0, p.rd - 50) * 0.3);
async function tick() {
  if (busy) return;
  busy = true;
  try {
    for (const [id, p] of waiting) {
      if (waiting.get(id) !== p) continue;
      const near = await redis.zrangebyscore(key(p.tc), p.rating - span(p), p.rating + span(p));
      const other = near.find(o => o !== id && waiting.has(o) && Math.abs(waiting.get(o).rating - p.rating) <= span(waiting.get(o)));
      if (other) { await leave(id); await leave(other); await createGame(id, other, p.tc); }
      else if (Date.now() >= p.offerAt) { // предлагаем бота; игрок остаётся в очереди, позже предложим снова
        p.offerAt = Date.now() + OFFER_MS;
        send(id, { type: 'offer_bot' });
      }
    }
    if (!waiting.size) { clearInterval(timer); timer = undefined; }
  } catch (e) { console.error(e); }
  finally { busy = false; }
}
export const clearQueues = () => redis.del(...Object.keys(TC).map(key));
