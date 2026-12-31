import { Chess } from 'chess.js';
// [название, глубина, доля случайных ходов, лимит мс]
export const LEVELS = [['Новичок', 1, .7, 200], ['Любитель', 1, .25, 300], ['Средний', 2, .08, 700], ['Сильный', 3, 0, 1500], ['Эксперт', 4, 0, 3000]];
const V = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const evaluate = c => c.board().flat().reduce((s, p, i) => {
  if (!p) return s;
  const center = p.type === 'k' ? 0 : 14 - 2 * (Math.abs(3.5 - i % 8) + Math.abs(3.5 - Math.floor(i / 8)));
  return s + (p.color === c.turn() ? 1 : -1) * (V[p.type] + center);
}, 0);
const ordered = c => c.moves().sort((a, b) => b.includes('x') - a.includes('x'));
function search(c, depth, alpha, beta, end) {
  if (Date.now() > end) throw new Error('time');
  const moves = ordered(c);
  if (!moves.length) return c.inCheck() ? -1e5 - depth : 0;
  if (!depth) return evaluate(c);
  for (const m of moves) {
    c.move(m);
    const v = -search(c, depth - 1, -beta, -alpha, end);
    c.undo();
    if (v >= beta) return v;
    alpha = Math.max(alpha, v);
  }
  return alpha;
}
export function botMove(chess, level) {
  const [, depth, random, ms] = LEVELS[level], all = chess.moves();
  if (!all.length) return null;
  let best = all[Math.floor(Math.random() * all.length)];
  if (Math.random() < random) return best;
  const end = Date.now() + ms;
  try {
    for (let d = 1; d <= depth; d++) { // углубляемся, пока хватает времени
      const c = new Chess(chess.fen());
      let top = -Infinity, pick = best;
      for (const m of ordered(c)) {
        c.move(m);
        const v = -search(c, d - 1, -Infinity, -top + 1, end) + Math.random();
        c.undo();
        if (v > top) { top = v; pick = m; }
      }
      best = pick;
    }
  } catch (e) { if (e.message !== 'time') throw e; }
  return best;
}
