import { Chess } from 'chess.js';
import { reach } from './premove.js';
// Эвристика без движка. Для Stockfish достаточно заменить analyze() и пороги в classifyMove().
const V = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const NAME = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь' };
const BOOK = ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6', 'e4 c5 Nc3 Nc6 g3 g6', 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7', 'e4 e6 d4 d5 e5 c5 c3 Nc6', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', 'e4 d5 exd5 Qxd5 Nc3 Qa5', 'e4 d6 d4 Nf6 Nc3 g6',
  'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4', 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6', 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O', 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O', 'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7', 'c4 e5 Nc3 Nf6 Nf3 Nc6', 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7'];

function positional(board, color) {
  let score = 0;
  board.forEach((row, r) => row.forEach((p, f) => {
    if (!p) return;
    const sign = p.color === color ? 1 : -1, hits = reach(board, r, f);
    const free = hits.filter(([y, x]) => board[y][x]?.color !== p.color);
    score += sign * V[p.type];
    if (p.type !== 'k' && p.type !== 'p') score += sign * free.length * (p.type === 'q' ? 1 : 3); // мобильность
    score += sign * 6 * hits.filter(([y, x]) => (y === 3 || y === 4) && (x === 3 || x === 4)).length; // центр
    if ((r === 3 || r === 4) && (f === 3 || f === 4)) score += sign * 12;
    if (p.type === 'k') { // пешечный щит и открытые линии у короля (пока на доске ферзи)
      const d = p.color === 'w' ? -1 : 1;
      if (board.flat().some(q => q?.type === 'q' && q.color !== p.color))
        for (const x of [f - 1, f, f + 1]) if (x >= 0 && x < 8) score += sign * (board[r + d]?.[x]?.type === 'p' ? 14 : board.some(line => line[x]?.type === 'p' && line[x].color === p.color) ? 0 : -18);
    }
  }));
  return score;
}
const ordered = (c, captures) => c.moves({ verbose: false }).filter(m => !captures || m.includes('x')).sort((a, b) => b.includes('x') - a.includes('x'));
function search(c, depth, a, b, end, q = 4) {
  if (Date.now() > end) throw new Error('time');
  if (c.isCheckmate()) return -1e5 - depth;
  if (c.isDraw()) return 0;
  if (depth <= 0) { // досчитываем взятия, чтобы видеть висящие фигуры
    const stand = positional(c.board(), c.turn());
    if (stand >= b || q === 0) return stand;
    a = Math.max(a, stand);
  }
  for (const m of ordered(c, depth <= 0 && !c.inCheck())) {
    c.move(m);
    const v = -search(c, depth - 1, -b, -a, end, depth <= 0 ? q - 1 : q);
    c.undo();
    if (v >= b) return v;
    a = Math.max(a, v);
  }
  return a;
}
function analyze(fen, san, budget, maxDepth) {
  let result;
  for (const depth of maxDepth === 1 ? [0] : [1, 2]) { // 0: быстрая оценка (только взятия)
    const c = new Chess(fen), end = depth < 2 ? Infinity : Date.now() + budget;
    const value = (m, floor) => { c.move(m); const v = -search(c, depth, -Infinity, -floor, end); c.undo(); return v; };
    try {
      const played = value(san, -Infinity);
      let best = played, second = -Infinity;
      for (const m of ordered(c)) {
        if (m === san) continue;
        const v = value(m, best - 250);
        if (v > best) { second = Math.max(second, best); best = v; } else second = Math.max(second, v);
      }
      result = { played, best, second: played === best ? second : best };
    } catch (e) { if (e.message !== 'time') throw e; }
  }
  return result;
}
const win = cp => 1 / (1 + Math.exp(-cp / 250)); // «шансы» стороны, сделавшей ход

// что именно пошло не так: смотрим лучшие ответы соперника
function explain(after) {
  const c = new Chess(after);
  if (c.moves().some(m => m.endsWith('#'))) return 'соперник ставит мат';
  const takes = c.moves({ verbose: true }).filter(m => m.captured).sort((x, y) => V[y.captured] - V[x.captured]);
  const free = takes.find(m => { const t = new Chess(after); t.move(m.san); return !t.moves({ verbose: true }).some(r => r.to === m.to) || V[m.captured] > V[m.piece] + 50; });
  if (free) return `под боем ${NAME[free.captured]}`;
  for (const m of c.moves({ verbose: true })) {
    const t = new Chess(after); t.move(m.san);
    const board = t.board(), [r, f] = [8 - m.to[1], m.to.charCodeAt(0) - 97];
    const targets = reach(board, r, f).filter(([y, x]) => board[y][x] && board[y][x].color !== m.color && (board[y][x].type === 'k' || V[board[y][x].type] > V[m.piece]));
    if (targets.length > 1 && !t.moves({ verbose: true }).some(x => x.to === m.to)) return 'соперник получает вилку';
  }
  return 'позиция ухудшается';
}
export function classifyMove(fenBefore, san, fenAfter, history = [], maxDepth = 2) {
  const line = [...history, san].join(' ').replace(/[+#]/g, '');
  if (BOOK.some(b => `${b} `.startsWith(`${line} `))) return { label: 'book', reason: 'Книга: известный дебютный ход' };
  const after = new Chess(fenAfter);
  if (after.isCheckmate()) return { label: 'best', reason: 'Лучший ход: мат' };
  const { played, best, second } = analyze(fenBefore, san, 1500, maxDepth);
  const drop = win(best) - win(played), cpLoss = Math.max(0, best - played);
  const bad = (label, title) => ({ label, cpLoss, reason: `${title}: ${explain(fenAfter)}` });
  if (drop >= .18) return bad('blunder', 'Зевок');
  if (drop >= .1) return bad('mistake', 'Ошибка');
  if (drop >= .05) return bad('inaccuracy', 'Неточность');
  const move = new Chess(fenBefore).move(san);
  const sacrifice = move.piece !== 'p' && move.piece !== 'k' && V[move.piece] - (V[move.captured] || 0) >= 200 && after.moves({ verbose: true }).some(m => m.to === move.to);
  if (cpLoss <= 20 && sacrifice && win(played) >= .7 && win(second) < .95) return { label: 'brilliant', cpLoss, reason: 'Блестящий ход: выигрывающая жертва' };
  if (cpLoss <= 10 && win(played) - win(second) >= .18 && !move.captured) return { label: 'great', cpLoss, reason: 'Отличный ход: единственный сильный' };
  if (cpLoss <= 10) return { label: 'best', cpLoss, reason: 'Лучший из найденных ходов' };
  return drop < .02 ? { label: 'excellent', cpLoss, reason: 'Очень хороший ход' } : { label: 'good', cpLoss, reason: 'Хороший ход' };
}
