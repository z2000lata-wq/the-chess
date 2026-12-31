import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import Piece, { names } from './pieces.jsx';

export function replay(moves) {
  const chess = new Chess();
  moves.forEach(m => chess.move(m));
  return chess;
}
export default function Board({ moves, flip, side, onMove }) {
  const [sel, setSel] = useState(null);
  const chess = replay(moves), last = chess.history({ verbose: true }).at(-1);
  const mine = chess.turn() === side && !chess.isGameOver();
  const hints = sel ? chess.moves({ square: sel, verbose: true }) : [];
  useEffect(() => setSel(null), [moves.length, side]);
  let cells = chess.board().flatMap((row, r) => row.map((p, f) => ({ p, sq: 'abcdefgh'[f] + (8 - r), dark: (r + f) % 2 })));
  if (flip) cells.reverse();
  const at = sq => cells.findIndex(c => c.sq === sq);
  const slides = {};
  let ghost;
  if (last) {
    slides[last.to] = last.from;
    const rank = last.from[1];
    if (last.flags.includes('k')) slides['f' + rank] = 'h' + rank;
    if (last.flags.includes('q')) slides['d' + rank] = 'a' + rank;
    if (last.captured) ghost = { sq: last.flags.includes('e') ? last.to[0] + rank : last.to, type: last.captured, color: last.color === 'w' ? 'b' : 'w' };
  }
  const click = ({ sq, p }) => {
    if (!mine) return;
    if (hints.some(h => h.to === sq)) { onMove(sel, sq); setSel(null); }
    else setSel(p?.color === side && sq !== sel ? sq : null);
  };
  return <div className="board" role="group" aria-label="Шахматная доска">{cells.map((c, i) => {
    const hint = hints.some(h => h.to === c.sq), from = slides[c.sq];
    const cls = ['sq', c.dark ? 'dark' : 'light', (last?.from === c.sq || last?.to === c.sq) && 'last', sel === c.sq && 'sel',
      hint && (c.p || hints.some(h => h.to === c.sq && h.captured) ? 'take' : 'dot'),
      chess.inCheck() && c.p?.type === 'k' && c.p.color === chess.turn() && 'check'].filter(Boolean).join(' ');
    return <button key={c.sq} className={cls} onClick={() => click(c)}
      aria-label={`${c.sq}${c.p ? `, ${c.p.color === 'w' ? 'белые' : 'чёрные'}: ${names[c.p.type]}` : ''}${hint ? ', возможный ход' : ''}`}>
      {i % 8 === 0 && <small className="rank">{c.sq[1]}</small>}{i >= 56 && <small className="file">{c.sq[0]}</small>}
      {ghost?.sq === c.sq && <span key={`g${moves.length}`} className="ghost"><Piece {...ghost} /></span>}
      {c.p && <span key={from ? moves.length : 'still'} className={from ? 'man slide' : 'man'}
        style={from && { '--dx': `${(at(from) % 8 - i % 8) * 100}%`, '--dy': `${(Math.floor(at(from) / 8) - Math.floor(i / 8)) * 100}%` }}>
        <Piece {...c.p} /></span>}
    </button>;
  })}</div>;
}
