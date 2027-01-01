const LINES = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
export const rc = sq => [8 - Number(sq[1]), sq.charCodeAt(0) - 97];
// поля под боем фигуры с учётом блокировки (board = chess.board())
export function reach(board, r, f) {
  const p = board[r][f], out = [];
  const add = (y, x) => y >= 0 && y < 8 && x >= 0 && x < 8 && out.push([y, x]);
  if (p.type === 'p') { const d = p.color === 'w' ? -1 : 1; add(r + d, f - 1); add(r + d, f + 1); }
  else if (p.type === 'n' || p.type === 'k') (p.type === 'n' ? KNIGHT : [...LINES, ...DIAG]).forEach(([y, x]) => add(r + y, f + x));
  else for (const [y, x] of p.type === 'r' ? LINES : p.type === 'b' ? DIAG : [...LINES, ...DIAG])
    for (let i = 1; add(r + y * i, f + x * i) && !board[r + y * i][f + x * i]; i++);
  return out;
}
// можно ли поставить такой предход на текущей доске (очередь соперника)
export function canPremove(chess, from, to, color) {
  const board = chess.board(), [r, f] = rc(from), [y, x] = rc(to), p = board[r][f], target = board[y][x];
  if (!p || p.color !== color || target?.color === color) return false;
  if (p.type === 'p') {
    const d = color === 'w' ? -1 : 1;
    if (x !== f) return !!target && y === r + d && Math.abs(x - f) === 1;
    if (target) return false;
    return y === r + d || (r === (color === 'w' ? 6 : 1) && y === r + 2 * d && !board[r + d][f]);
  }
  if (p.type === 'k' && r === y && Math.abs(x - f) === 2) {
    const right = x > f ? 'k' : 'q', path = x > f ? [5, 6] : [1, 2, 3];
    return chess.fen().split(' ')[2].includes(color === 'w' ? right.toUpperCase() : right) && path.every(i => !board[r][i]);
  }
  return reach(board, r, f).some(([a, b]) => a === y && b === x);
}
