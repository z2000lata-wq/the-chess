// Компактный поиск для разбора ходов: доска 0x88, белые > 0, чёрные < 0; 1 P, 2 N, 3 B, 4 R, 5 Q, 6 K
export const VAL = [0, 100, 300, 300, 500, 900, 0];
export const MATE = 30000;
const DIRS = { 2: [31, 33, 14, 18, -31, -33, -14, -18], 3: [15, 17, -15, -17], 4: [1, -1, 16, -16] };
DIRS[5] = DIRS[6] = [...DIRS[3], ...DIRS[4]];
export const sqOf = s => (Number(s[1]) - 1) * 16 + s.charCodeAt(0) - 97;

export function position(fen) {
  const [rows, turn, castle, ep] = fen.split(' '), b = new Int8Array(128), king = {};
  rows.split('/').forEach((row, i) => {
    let f = 0;
    for (const c of row) {
      if (c >= '1' && c <= '8') { f += Number(c); continue; }
      const sq = (7 - i) * 16 + f++, side = c < 'a' ? 1 : -1, type = ' pnbrqk'.indexOf(c.toLowerCase());
      b[sq] = side * type;
      if (type === 6) king[side] = sq;
    }
  });
  return { b, king, side: turn === 'w' ? 1 : -1, castle, ep: ep === '-' ? -1 : sqOf(ep), stack: [] };
}
export function attacked({ b }, sq, by) {
  for (const d of [15, 17]) { const f = sq - by * d; if (!(f & 0x88) && b[f] === by) return true; }
  for (const t of [2, 6]) for (const d of DIRS[t]) { const f = sq + d; if (!(f & 0x88) && b[f] === by * t) return true; }
  for (const t of [3, 4]) for (const d of DIRS[t]) for (let f = sq + d; !(f & 0x88); f += d) if (b[f]) { if (b[f] === by * t || b[f] === by * 5) return true; break; }
  return false;
}
export const inCheck = p => attacked(p, p.king[p.side], -p.side);
export function gen(p, capturesOnly) {
  const { b, side } = p, out = [];
  const add = (f, t, extra = 0) => {
    const victim = extra === 'ep' ? 1 : Math.abs(b[t]);
    out.push({ f, t, extra, cap: victim, order: victim ? 100 + victim * 10 - Math.abs(b[f]) : 0 });
  };
  for (let f = 0; f < 120; f++) {
    if (f & 0x88 || b[f] * side <= 0) continue;
    const type = Math.abs(b[f]);
    if (type === 1) {
      const up = 16 * side, last = (f + up) >> 4 === (side > 0 ? 7 : 0);
      const push = t => last ? [5, 2].forEach(q => add(f, t, q)) : add(f, t);
      for (const d of [up - 1, up + 1]) { const t = f + d; if (t & 0x88) continue; if (b[t] * side < 0) push(t); else if (t === p.ep) add(f, t, 'ep'); }
      if (!b[f + up] && (!capturesOnly || last)) { push(f + up); if (f >> 4 === (side > 0 ? 1 : 6) && !b[f + 2 * up]) add(f, f + 2 * up, 'double'); }
      continue;
    }
    for (const d of DIRS[type]) for (let t = f + d; !(t & 0x88); t += d) {
      if (b[t] * side > 0) break;
      if (b[t] || !capturesOnly) add(f, t);
      if (b[t] || type === 2 || type === 6) break;
    }
    if (type === 6 && !capturesOnly && f === (side > 0 ? 4 : 116) && !attacked(p, f, -side)) {
      for (const [flag, step, empty] of [['K', 1, [1, 2]], ['Q', -1, [-1, -2, -3]]])
        if (p.castle.includes(side > 0 ? flag : flag.toLowerCase()) && empty.every(i => !b[f + i]) && b[f + step * (step > 0 ? 3 : 4)] === side * 4 && !attacked(p, f + step, -side)) add(f, f + 2 * step, 'castle');
    }
  }
  return out;
}
// выполняет ход; false (с откатом), если король остаётся под боем
export function make(p, m) {
  const { b, side } = p, piece = b[m.f], undo = { m, piece, captured: b[m.t], ep: p.ep, castle: p.castle };
  b[m.t] = typeof m.extra === 'number' && m.extra ? side * m.extra : piece;
  b[m.f] = 0;
  if (m.extra === 'ep') b[m.t - 16 * side] = 0;
  if (m.extra === 'castle') { const from = m.t > m.f ? m.f + 3 : m.f - 4, to = (m.f + m.t) / 2; b[to] = b[from]; b[from] = 0; }
  if (Math.abs(piece) === 6) { p.king[side] = m.t; p.castle = p.castle.replace(side > 0 ? /[KQ]/g : /[kq]/g, ''); }
  p.ep = m.extra === 'double' ? m.f + 16 * side : -1;
  p.stack.push(undo);
  p.side = -side;
  if (attacked(p, p.king[side], -side)) { unmake(p); return false; }
  return true;
}
export function unmake(p) {
  const { m, piece, captured, ep, castle } = p.stack.pop(), side = p.side = -p.side, { b } = p;
  b[m.f] = piece;
  b[m.t] = captured;
  if (m.extra === 'ep') b[m.t - 16 * side] = -side;
  if (m.extra === 'castle') { const from = m.t > m.f ? m.f + 3 : m.f - 4, to = (m.f + m.t) / 2; b[from] = b[to]; b[to] = 0; }
  if (Math.abs(piece) === 6) p.king[side] = m.f;
  p.ep = ep; p.castle = castle;
}
export function evaluate(p) {
  const { b, king } = p, files = { 1: Array(8).fill(0), [-1]: Array(8).fill(0) };
  let score = 0, heavy = 0;
  for (let s = 0; s < 120; s++) if (!(s & 0x88) && b[s]) {
    if (Math.abs(b[s]) === 1) files[Math.sign(b[s])][s & 7]++;
    else heavy += VAL[Math.abs(b[s])];
  }
  const middle = heavy > 2600;
  for (let s = 0; s < 120; s++) {
    if (s & 0x88 || !b[s]) continue;
    const side = Math.sign(b[s]), type = Math.abs(b[s]), file = s & 7, rank = side > 0 ? s >> 4 : 7 - (s >> 4);
    const center = 6 - Math.abs(2 * file - 7) / 2 - Math.abs(2 * rank - 7) / 2;
    let v = VAL[type];
    if (type === 1) v += rank * 4 + (file > 1 && file < 6 ? rank * 3 : 0) - (files[side][file] > 1 ? 12 : 0) - (!files[side][file - 1] && !files[side][file + 1] ? 12 : 0);
    else if (type === 6) {
      if (!middle) v += center * 6;
      else {
        v -= rank * 45; // король, вытянутый в центр, в опасности
        for (const d of [15, 16, 17]) if (b[s + side * d] === side) v += 14;
        for (const d of DIRS[6]) if (!((s + d) & 0x88) && attacked(p, s + d, -side)) v -= 14;
      }
    } else {
      let moves = 0;
      for (const d of DIRS[type]) for (let t = s + d; !(t & 0x88); t += d) { if (b[t] * side > 0) break; moves++; if (b[t] || type === 2) break; }
      v += moves * (type === 5 ? 1 : 4) + (type < 4 ? center * 5 - (rank === 0 ? 18 : 0) : 0);
    }
    score += side * v;
  }
  return score * p.side;
}
// SEE: сколько выигрывает сторона на ходу серией взятий на поле sq (можно остановиться в любой момент)
export function exchange(p, sq) {
  const takes = gen(p, true).filter(m => m.t === sq).sort((a, b) => VAL[Math.abs(p.b[a.f])] - VAL[Math.abs(p.b[b.f])] || Math.abs(p.b[a.f]) - Math.abs(p.b[b.f]));
  for (const m of takes) {
    if (!make(p, m)) continue;
    const gain = Math.max(0, VAL[m.cap] - exchange(p, sq));
    unmake(p);
    return gain;
  }
  return 0;
}
export function see(p, m) {
  if (!make(p, m)) return 0;
  const result = VAL[m.cap] - exchange(p, m.t);
  unmake(p);
  return result;
}
const TIME = Symbol('time');
export function createSearch(p, deadline) {
  let nodes = 0;
  const killers = []; // тихие ходы, давшие отсечение на этой высоте
  const tick = () => { if (!(++nodes & 1023) && Date.now() > deadline()) throw TIME; };
  function quiet(alpha, beta, ply) {
    tick();
    const check = ply < 8 && inCheck(p);
    if (!check) {
      const stand = evaluate(p);
      if (stand >= beta || ply > 16) return stand; // цепочки разменов доигрываются до конца
      alpha = Math.max(alpha, stand);
    }
    let legal = 0;
    for (const m of gen(p, !check).sort((x, y) => y.order - x.order)) {
      if (!make(p, m)) continue;
      legal++;
      const v = -quiet(-beta, -alpha, ply + 1);
      unmake(p);
      if (v >= beta) return v;
      alpha = Math.max(alpha, v);
    }
    return check && !legal ? -MATE + p.stack.length : alpha;
  }
  function search(depth, alpha, beta) {
    tick();
    const check = inCheck(p);
    if (check && p.stack.length < 10) depth++; // продление на шахах
    if (depth <= 0) return quiet(alpha, beta, 0);
    let legal = 0;
    const height = p.stack.length, killer = killers[height];
    const rank = m => m.order || (killer && m.f === killer.f && m.t === killer.t ? 50 : 0);
    for (const m of gen(p).sort((x, y) => rank(y) - rank(x))) {
      if (!make(p, m)) continue;
      legal++;
      const v = -search(depth - 1, -beta, -alpha);
      unmake(p);
      if (v >= beta) { if (!m.cap) killers[height] = m; return v; }
      alpha = Math.max(alpha, v);
    }
    return legal ? alpha : check ? -MATE + p.stack.length : 0;
  }
  return search;
}
export { TIME };
