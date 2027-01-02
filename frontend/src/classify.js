import { Chess } from 'chess.js';
import { position, gen, make, unmake, inCheck, createSearch, sqOf, see, exchange, VAL, MATE, TIME } from './engine.js';
import { BOOK, key } from './openings.js';
// Эвристика без Stockfish: analyze() можно заменить движком, пороги cp_loss останутся.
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
    limit = depth <= 3 ? Infinity : started + budget; // 3 полухода считаем всегда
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
// «шансы» ходящей стороны по оценке в сотых пешки
const win = cp => 1 / (1 + Math.exp(-cp / 250));
// что соперник выигрывает ответом
function explain(after) {
  const p = position(after);
  const threat = gen(p, true).map(m => ({ m, gain: see(p, m) })).sort((a, b) => b.gain - a.gain)[0];
  return threat?.gain >= 200 ? `под боем ${NAME[threat.m.cap]}` : 'соперник получает сильный ответ';
}
export function classifyMove(fenBefore, san, fenAfter, history = [], budget = 130) {
  // в книге только проверенные линии, поэтому тактическая оценка не нужна
  if (BOOK.has(key(fenAfter))) return { label: 'book', reason: 'Книга: известная дебютная позиция' };
  if (new Chess(fenAfter).isCheckmate()) return { label: 'best', reason: 'Лучший ход: мат' };
  const move = new Chess(fenBefore).move(san), from = sqOf(move.from), to = sqOf(move.to);
  if (new Chess(fenBefore).moves().length === 1) return { label: 'good', reason: 'Единственный возможный ход' };
  const { played, best, second } = analyze(fenBefore, from, to, budget);
  const cpLoss = Math.max(0, best - played), out = (label, reason) => ({ label, cpLoss, reason });
  if (played < MATED) {
    const inMoves = Math.max(1, Math.ceil((played + MATE - 1) / 2));
    return best < MATED || (inMoves > 1 && win(best) <= .09) ? out('good', 'Позиция проиграна, мата всё равно не избежать') : out('blunder', `Зевок: допускает мат в ${inMoves}`);
  }
  const before = win(best), drop = before - win(played), check = /[+#]/.test(san);
  const p = position(fenBefore), swap = see(p, gen(p).find(m => m.f === from && m.t === to));
  const recapture = move.captured && history.at(-1)?.includes(`x${move.to}`);
  // жертва по SEE: отдаём материал, и при этом остаёмся с выигрышем
  if (swap <= -200 && cpLoss <= 50 && before < .95) {
    if (played >= 300 || played > -MATED) return out('brilliant', 'Блестящий ход: жертва ведёт к выигрышу');
    if (check && played >= -100) return out('great', 'Жертва с атакой на короля');
  }
  if (played >= 600 && new Chess(fenBefore).moves().some(m => m.endsWith('#'))) return out('good', 'Был мат в один ход');
  // позиция уже проиграна: отрицательные значки были бы шумом
  if (before <= .09) return out('good', 'Позиция проиграна, ход не меняет оценку');
  // ход сразу отдаёт материал на поле, куда пошли (по SEE), и поиск это подтверждает
  const after = position(fenAfter), loss = exchange(after, to) - VAL[p.b[to] ? Math.abs(p.b[to]) : 0];
  if (loss >= 100 && cpLoss >= 60 && drop < .16) return out('mistake', 'Ошибка: ход сразу отдаёт материал');
  if (drop >= .16) return out('blunder', `Зевок: ${explain(fenAfter)}`);
  if (drop >= .11) return out('mistake', `Ошибка: ${explain(fenAfter)}`);
  if (drop >= .07) return out('inaccuracy', 'Неточность: был ход заметно лучше');
  // звёзды только за ключевые ходы; в решённой позиции лишь за мат и превращение
  const decided = Math.abs(best) > 500, promotion = san.includes('=');
  if (cpLoss <= 10 && promotion) return out('best', 'Превращение пешки');
  if (decided) return check && played > -MATED && cpLoss <= 10 ? out('best', 'Шах, ведущий к мату') : out('good', 'Хороший ход');
  if (cpLoss <= 10) {
    const gap = before - win(second), wins = swap >= 100 && !recapture;
    if (gap >= .2 && !move.captured) return out('great', 'Отличный ход: единственный сильный');
    if (wins) return out('best', 'Тактика: выигрывает материал');
    if (check && (gap >= .08 || played > -MATED)) return out('best', 'Ключевой шах');
    if (gap >= .12 && !move.captured) return out('best', 'Сильнейший ресурс в позиции');
  }
  return cpLoss <= 25 ? out('excellent', 'Очень хороший ход') : out('good', 'Хороший ход');
}
