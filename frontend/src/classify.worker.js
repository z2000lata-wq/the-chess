import { Chess } from 'chess.js';
import { classifyMove } from './classify.js';
onmessage = ({ data: { moves, done } }) => {
  const chess = new Chess();
  moves.forEach((san, i) => {
    const before = chess.fen();
    chess.move(san);
    const key = moves.slice(0, i + 1).join(' ');
    if (!done.includes(key)) postMessage({ key, result: classifyMove(before, san, chess.fen(), moves.slice(0, i)) });
  });
};
