import { Chess } from 'chess.js';
import { position, gen, make, unmake, inCheck, createSearch, sqOf, VAL, MATE, TIME } from './engine.js';
// Эвристика без Stockfish: analyze() можно заменить движком, пороги cp_loss останутся.
const BOOK = ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6', 'e4 c5 Nc3 Nc6 g3 g6', 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7', 'e4 e6 d4 d5 e5 c5 c3 Nc6', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', 'e4 d5 exd5 Qxd5 Nc3 Qa5', 'e4 d6 d4 Nf6 Nc3 g6',
  'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4', 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6', 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O', 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O', 'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7', 'c4 e5 Nc3 Nf6 Nf3 Nc6', 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7'];
const NAME = ['', 'пешка', 'конь', 'слон', 'ладья', 'ферзь'];
const MATED = -MATE + 100;

// оценки в сотых пешки с точки зрения ходящего: сыгранный, лучший и второй ход
function analyze(fen, from, to, budget) {
  const p = position(fen), started = Date.now();
  let limit = Infinity, result;
  const search = createSearch(p, () => limit);
  let moves = gen(p).filter(m => make(p, m) && (unmake(p), true)).sort((a, b) => b.order - a.order);
  const mine = moves.find(m => m.f === from && m.t === to);
  const score = (m, depth, floor) => { make(p, m); const v = -search(depth - 1, -Infinity, -floor); unmake(p); return v; };
  for (let depth = 2; depth <= 7; depth++) {
    limit = depth <= 4 ? Infinity : started + budget; // 4 полухода считаем всегда
    try {
      const played = score(mine, depth, -Infinity);
      let best = played, second = -Infinity, top = mine;
      for (const m of moves) {
        if (m === mine) continue;
        const v = score(m, depth, best - 200);
        m.score = v;
        if (v > best) { second = best; best = v; top = m; } else second = Math.max(second, v);
      }
      result = { played, best, second: top === mine ? second : best, depth };
      mine.score = played;
      moves.sort((a, b) => b.score - a.score);
    } catch (e) {
      if (e !== TIME) throw e;
      while (p.stack.length) unmake(p);
      break;
    }
    if (Date.now() - started > budget) break;
  }
  return result;
}
// жертва: соперник может взять фигуру, а мы отдаём минимум две пешки; initiative: после взятия есть шах
function sacrificeInfo(fen, from, to) {
  const p = position(fen), mine = gen(p).find(m => m.f === from && m.t === to);
  const moved = VAL[Math.abs(p.b[from])], gain = VAL[mine.cap];
  make(p, mine);
  let sacrifice = false, initiative = false;
  for (const reply of gen(p, true)) {
    if (reply.t !== to || moved - gain < 200 || !make(p, reply)) continue;
    sacrifice = true;
    for (const next of gen(p)) if (make(p, next)) { if (inCheck(p)) initiative = true; unmake(p); }
    unmake(p);
  }
  return { sacrifice, initiative };
}
// что соперник выигрывает ответом
function explain(after) {
  const takes = new Chess(after).moves({ verbose: true }).filter(m => m.captured).sort((a, b) => VAL[' pnbrqk'.indexOf(b.captured)] - VAL[' pnbrqk'.indexOf(a.captured)]);
  return takes[0] && takes[0].captured !== 'p' ? `под боем ${NAME[' pnbrqk'.indexOf(takes[0].captured)]}` : 'соперник получает сильный ответ';
}
export function classifyMove(fenBefore, san, fenAfter, history = [], budget = 250) {
  const line = [...history, san].join(' ').replace(/[+#]/g, '');
  if (BOOK.some(b => `${b} `.startsWith(`${line} `))) return { label: 'book', reason: 'Книга: известный дебютный ход' };
  if (new Chess(fenAfter).isCheckmate()) return { label: 'best', reason: 'Лучший ход: мат' };
  const move = new Chess(fenBefore).move(san), from = sqOf(move.from), to = sqOf(move.to);
  if (new Chess(fenBefore).moves().length === 1) return { label: 'good', reason: 'Единственный возможный ход' };
  const { played, best, second } = analyze(fenBefore, from, to, budget);
  const cpLoss = Math.max(0, best - played), out = (label, reason) => ({ label, cpLoss, reason });
  if (played < MATED) {
    const inMoves = Math.max(1, Math.ceil((played + MATE - 1) / 2));
    return best < MATED ? out('good', 'Мата уже не избежать') : out('blunder', `Зевок: допускает мат в ${inMoves}`);
  }
  const { sacrifice, initiative } = sacrificeInfo(fenBefore, from, to);
  if (sacrifice) {
    if (cpLoss < 100 && (played > -MATED || (played >= 150 && best < 600))) return out('brilliant', 'Блестящий ход: жертва с сильной атакой');
    if (initiative && played >= -150) return out('great', 'Жертва с атакой на короля');
    if (initiative && played >= -350) return out('interesting', 'Интересная жертва: расчёт не доказывает ни выигрыш, ни проигрыш');
  }
  const winning = played > 600, lost = best < -700; // в решённой позиции потери весят меньше
  if (cpLoss >= 170 && !winning && !lost) return out('blunder', `Зевок: ${explain(fenAfter)}`);
  if (cpLoss >= 100 && !winning) return lost ? out('inaccuracy', 'Неточность') : out('mistake', `Ошибка: ${explain(fenAfter)}`);
  if (cpLoss >= 50 && !winning && !lost) return out('inaccuracy', 'Неточность: был ход заметно лучше');
  if (cpLoss <= 10) return best - second >= 200 && played > -150 && !move.captured ? out('great', 'Отличный ход: единственный сильный') : out('best', 'Лучший из найденных ходов');
  return cpLoss <= 25 ? out('excellent', 'Очень хороший ход') : out('good', 'Хороший ход');
}
