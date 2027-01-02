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
// фигура на sq бьёт две ценные цели: короля, более дорогую или незащищённую фигуру
function forks(p, sq) {
  const mover = Math.abs(p.b[sq]);
  p.side = -p.side;
  const targets = gen(p, true).filter(m => m.f === sq);
  const hit = new Map(targets.filter(m => {
    if (m.cap === 6 || VAL[m.cap] > VAL[mover]) return true;
    return m.cap > 1 && see(p, m) >= VAL[m.cap];
  }).map(m => [m.t, m.cap]));
  p.side = -p.side;
  return hit.size >= 2 ? [...hit.values()] : null;
}
// будь сейчас снова наш ход, был бы мат в один
function threatensMate(fen) {
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  try { return new Chess(parts.join(' ')).moves().some(m => m.endsWith('#')); } catch { return false; }
}
// может ли соперник ответом поставить вилку на ферзя так, что его фигуру не взять даром
function allowsQueenFork(fen) {
  const p = position(fen);
  return gen(p).some(m => {
    if (!make(p, m)) return false;
    p.side = -p.side;
    const queen = gen(p, true).some(x => x.f === m.t && x.cap === 5);
    p.side = -p.side;
    const safe = queen && exchange(p, m.t) <= 100;
    const hit = safe && forks(p, m.t);
    unmake(p);
    return !!hit;
  });
}
function attacksBigger(fen, sq) {
  const p = position(fen);
  p.side = -p.side;
  return gen(p, true).some(m => m.f === sq && m.cap > 1 && VAL[m.cap] > VAL[Math.abs(p.b[sq])]);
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
  if (swap <= -200 && cpLoss <= 50) {
    if (played >= 300 || played > -MATED) return out('brilliant', 'Блестящий ход: жертва ведёт к выигрышу');
    if (check && played >= -100) return out('great', 'Жертва с атакой на короля');
  }
  if (played >= 600 && new Chess(fenBefore).moves().some(m => m.endsWith('#'))) return out('good', 'Был мат в один ход');
  // позиция уже проиграна: отрицательные значки были бы шумом
  const hopeless = before <= .09; // гасим только отрицательные значки
  // что соперник может выиграть сразу после хода (по SEE, на любом поле)
  const reply = position(fenAfter), taken = VAL[' pnbrqk'.indexOf(move.captured || ' ')];
  const net = Math.max(0, ...gen(reply, true).map(m => see(reply, m))) - taken;
  const evenTrade = !!move.captured && (net <= 0 || swap >= 0); // равный или выгодный размен не наказываем
  // тихое нападение на более ценную фигуру без потери материала — не ошибка
  if (!move.captured && net < 100 && cpLoss > 30 && cpLoss < 150 && attacksBigger(fenAfter, to)) return out('good', 'Активный ход: нападение на фигуру');
  const onMoved = exchange(reply, to) >= 100;
  // перевес остаётся подавляющим, а теряется лишь часть материала: это ошибка, но не зевок
  if (!evenTrade && onMoved && played >= 600 && net > 0 && net < 500 && cpLoss >= 150) return out('mistake', `Ошибка: ${explain(fenAfter)}`);
  // в проигранной позиции потеря фигуры, которую можно было сохранить, отмечается мягко
  if (!evenTrade && hopeless && net >= 300 && net < 450 && cpLoss >= 200) return out('mistake', `Ошибка: ${explain(fenAfter)}`);
  // явный зевок материала виден при любом перевесе
  if (!evenTrade && net >= (hopeless ? 450 : 150) && cpLoss >= 150) return out('blunder', `Зевок: ${explain(fenAfter)}`);
  if (!hopeless && cpLoss >= 150 && allowsQueenFork(fenAfter)) return out('blunder', 'Зевок: соперник ставит вилку на ферзя');
  // ход сразу отдаёт материал на поле, куда пошли (по SEE), и поиск это подтверждает
  const after = position(fenAfter), loss = exchange(after, to) - VAL[p.b[to] ? Math.abs(p.b[to]) : 0];
  if (!evenTrade && !hopeless && loss >= 100 && cpLoss >= 60 && drop < .16) return out('mistake', 'Ошибка: ход сразу отдаёт материал');
  // без немедленной потери и без проигранной позиции это упущенный шанс, а не зевок
  if (!evenTrade && !hopeless && drop >= .16 && net < 100 && played > -200) return out('mistake', 'Ошибка: был ход намного сильнее');
  if (!evenTrade && !hopeless && drop >= .16) return out('blunder', `Зевок: ${explain(fenAfter)}`);
  if (!evenTrade && !hopeless && drop >= .11 && net >= 100) return out('mistake', `Ошибка: ${explain(fenAfter)}`);
  if (!evenTrade && !hopeless && drop >= .07) return out('inaccuracy', 'Неточность: был ход заметно лучше');
  // положительные значки оцениваются по самому ходу, а не по общему перевесу
  // вилка с ферзём под боем — сильная тактика, даже если в выигранной позиции было ещё лучше
  if (cpLoss <= 350 && played >= 300 && forks(after, to)?.includes(5)) return out('great', cpLoss > 30 ? 'Вилка на ферзя (был ход ещё сильнее)' : 'Вилка на ферзя');
  if (best > -MATED && played < -MATED) return out('good', 'Был форсированный мат');
  if (san.includes('=Q') && played >= 500 && cpLoss <= 250) return out('best', 'Превращение в ферзя');
  if (cpLoss <= 100 && swap >= 450 && !recapture) return out('best', 'Тактика: забирает ладью или ферзя');
  if (cpLoss <= 30) {
    // что соперник взял предыдущим ходом на этом же поле (для обратных взятий)
    const prev = new Chess();
    if (recapture) history.forEach(m => prev.move(m));
    const owed = recapture ? VAL[' pnbrqk'.indexOf(prev.history({ verbose: true }).at(-1).captured || ' ')] : 0;
    if (cpLoss <= 10 && swap - owed >= 200) return out('best', 'Тактика: выигрывает материал');
    if (cpLoss <= 10 && check && swap >= 100) return out('best', 'Шах с выигрышем материала');
    if (move.piece === 'p' && /[27]/.test(move.to[1]) && swap >= 0) return out('best', 'Пешка у порога превращения');
    const gap = best - second, quiet = !move.captured;
    if (san.includes('=')) return out('best', 'Превращение пешки');
    if (check && played > -MATED) return out('best', 'Шах, ведущий к мату');
    if (forks(after, to)) return out('great', 'Двойной удар: под боем сразу две цели');
    if (swap >= 300 && !recapture) return out('best', 'Тактика: выигрывает фигуру или ладью');
    if (!check && before > .25 && threatensMate(fenAfter)) return out('great', 'Создаёт угрозу мата');
    if (!hopeless && cpLoss <= 10 && !recapture && !(move.captured && swap >= 0 && swap < 300)) {
      if (quiet && gap >= 150 && before > .25 && attacksBigger(fenAfter, to)) return out('great', 'Отличный ход: единственный сильный');
      if (check && gap >= 40) return out('best', 'Ключевой шах');
      if (gap >= 100 && (!quiet || attacksBigger(fenAfter, to))) return out('best', 'Явно лучший ход в позиции');
    }
  }
  return cpLoss <= 25 ? out('excellent', 'Очень хороший ход') : out('good', 'Хороший ход');
}
