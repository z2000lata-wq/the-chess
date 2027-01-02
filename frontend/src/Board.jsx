import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import Mark from './Mark.jsx';
import { canPremove } from './premove.js';
import Piece, { names } from './pieces.jsx';

export function replay(moves) {
  const chess = new Chess();
  moves.forEach(m => chess.move(m));
  return chess;
}
export default function Board({ moves, flip, own, premove, onPremove, onMove, marks = [] }) {
  const [sel, setSel] = useState(null), [drag, setDrag] = useState(null), [arrows, setArrows] = useState([]);
  const root = useRef(), right = useRef(null), dropped = useRef(null);
  const chess = replay(moves), played = chess.history({ verbose: true }), last = played.at(-1), prev = played.at(-2);
  // значки двух последних ходов: свой не пропадает после ответа соперника
  const markOn = sq => last?.to === sq ? marks[1] : prev?.to === sq && last.from !== sq ? marks[0] : null;
  const mine = chess.turn() === own;
  const hints = sel && mine ? chess.moves({ square: sel, verbose: true }) : [];
  useEffect(() => setArrows([]), [moves.length]);
  useEffect(() => { setSel(null); setDrag(null); }, [own]);
  let cells = chess.board().flatMap((row, r) => row.map((p, f) => ({ p, sq: 'abcdefgh'[f] + (8 - r), dark: (r + f) % 2 })));
  if (flip) cells.reverse();
  const at = sq => cells.findIndex(c => c.sq === sq);
  const piece = sq => cells[at(sq)]?.p;

  const attempt = (from, to) => {
    if (!own || from === to) return;
    if (!mine) { if (canPremove(chess, from, to, own)) onPremove({ from, to }); }
    else if (chess.moves({ square: from, verbose: true }).some(m => m.to === to)) onMove(from, to);
  };
  const tap = sq => {
    if (!own) return;
    if (premove) onPremove(null);
    if (piece(sq)?.color === own) setSel(sel === sq ? null : sq);
    else { if (sel) attempt(sel, sq); setSel(null); }
  };
  const locate = e => {
    const b = root.current.getBoundingClientRect();
    const x = Math.floor((e.clientX - b.left) / b.width * 8), y = Math.floor((e.clientY - b.top) / b.height * 8);
    return x >= 0 && x < 8 && y >= 0 && y < 8 ? cells[y * 8 + x].sq : null;
  };
  const down = e => {
    const sq = locate(e);
    if (!sq) return;
    if (e.button === 2) { right.current = sq; return; }
    if (e.button !== 0) return;
    setArrows([]);
    if (piece(sq)?.color === own) {
      root.current.setPointerCapture(e.pointerId);
      if (premove) onPremove(null);
      setDrag({ from: sq, sx: e.clientX, sy: e.clientY, x: 0, y: 0, over: sq, again: sel === sq });
      setSel(sq);
    } else tap(sq);
  };
  const move = e => drag && setDrag({ ...drag, x: e.clientX - drag.sx, y: e.clientY - drag.sy, over: locate(e) });
  const up = e => {
    const sq = locate(e);
    if (e.button === 2) {
      let from = right.current;
      right.current = null;
      if (premove) return onPremove(null);
      if (!from || !sq) return;
      if (from === sq) from = sel && sel !== sq ? sel : null;
      if (!from) return setArrows([]);
      return setArrows(a => a.some(x => x[0] === from && x[1] === sq) ? a.filter(x => x[0] !== from || x[1] !== sq) : [...a, [from, sq]]);
    }
    if (!drag) return;
    if (sq && sq !== drag.from) { dropped.current = mine ? drag.from + sq : null; attempt(drag.from, sq); setSel(null); }
    else if (drag.again) setSel(null);
    setDrag(null);
  };

  const slides = {};
  let ghost;
  if (last) {
    const byDrag = dropped.current === last.from + last.to;
    if (dropped.current !== last.from + last.to) slides[last.to] = last.from;
    const rank = last.from[1];
    if (last.flags.includes('k')) slides['f' + rank] = 'h' + rank;
    if (last.flags.includes('q')) slides['d' + rank] = 'a' + rank;
    if (last.captured && !byDrag) ghost = { sq: last.flags.includes('e') ? last.to[0] + rank : last.to, type: last.captured, color: last.color === 'w' ? 'b' : 'w' };
  }
  const line = ([from, to]) => {
    const i = at(from), j = at(to);
    return <line key={from + to} x1={i % 8 + .5} y1={Math.floor(i / 8) + .5} x2={j % 8 + .5} y2={Math.floor(j / 8) + .5} stroke="#e0902a" strokeWidth=".16" opacity=".85" markerEnd="url(#tip)" />;
  };
  return <div className="boardwrap" onContextMenu={e => e.preventDefault()}>
    <div className="board" ref={root} role="group" aria-label="Шахматная доска" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>{cells.map((c, i) => {
      const hint = hints.some(h => h.to === c.sq), from = slides[c.sq], dragged = drag?.from === c.sq;
      const cls = ['sq', c.dark ? 'dark' : 'light', (last?.from === c.sq || last?.to === c.sq) && 'last', sel === c.sq && 'sel', c.p?.color === own && 'mine',
        hint && (c.p || hints.some(h => h.to === c.sq && h.captured) ? 'take' : 'dot'), drag && drag.over === c.sq && 'over',
        (premove?.from === c.sq || premove?.to === c.sq) && 'pre', chess.inCheck() && c.p?.type === 'k' && c.p.color === chess.turn() && 'check'].filter(Boolean).join(' ');
      return <button type="button" key={c.sq} className={cls} onClick={e => e.detail === 0 && tap(c.sq)}
        aria-label={`${c.sq}${c.p ? `, ${c.p.color === 'w' ? 'белые' : 'чёрные'}: ${names[c.p.type]}` : ''}${hint ? ', возможный ход' : ''}`}>
        {i % 8 === 0 && <small className="rank">{c.sq[1]}</small>}{i >= 56 && <small className="file">{c.sq[0]}</small>}
        {ghost?.sq === c.sq && <span key={`g${moves.length}`} className="ghost"><Piece type={ghost.type} color={ghost.color} /></span>}
        {c.p && <span key={from ? moves.length : 'still'} className={`man${from ? ' slide' : ''}${dragged ? ' drag' : ''}${premove?.from === c.sq && c.p.color === own ? ' lifted' : ''}${premove?.to === c.sq ? ' covered' : ''}`}
          style={dragged ? { '--x': `${drag.x}px`, '--y': `${drag.y}px` } : from && { '--dx': `${(at(from) % 8 - i % 8) * 100}%`, '--dy': `${(Math.floor(at(from) / 8) - Math.floor(i / 8)) * 100}%` }}>
          <Piece {...c.p} /></span>}
        {premove?.to === c.sq && piece(premove.from) && <span className="man planned"><Piece {...piece(premove.from)} /></span>}
        <Mark mark={markOn(c.sq)} />
      </button>;
    })}</div>
    <svg className="arrows" viewBox="0 0 8 8" aria-hidden="true">
      <defs><marker id="tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5 0 10z" fill="#e0902a" /></marker></defs>
      {arrows.map(line)}
    </svg>
  </div>;
}
