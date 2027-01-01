import { useSyncExternalStore } from 'react';
import Piece from './pieces.jsx';
import Icon from './icons.jsx';

const OPTIONS = {
  theme: [['dark', 'Тёмная'], ['light', 'Светлая']],
  board: [['wood', 'Wood'], ['slate', 'Slate'], ['blue', 'Tournament'], ['cherry', 'Cherry'], ['marble', 'Marble'], ['night', 'Graphite'], ['walnut', 'Walnut'], ['ice', 'Ice']],
  pieces: [['classic', 'Classic'], ['merida', 'Traditional'], ['bold', 'Bold'], ['minimal', 'Minimal'], ['soft', 'Soft'], ['paper', 'Paper'], ['chessnut', 'Chessnut'], ['companion', 'Companion'], ['ivory', 'Ivory'], ['bold', 'Bold'], ['fine', 'Fine'], ['slate', 'Slate'], ['wine', 'Wine'], ['graphite', 'Graphite'], ['amber', 'Amber']],
};
const listeners = new Set();
let prefs = {};
for (const [k, list] of Object.entries(OPTIONS)) {
  let v;
  try { v = localStorage.getItem(k); } catch {}
  prefs[k] = list.some(o => o[0] === v) ? v : list[0][0];
  document.documentElement.dataset[k] = prefs[k];
}
function set(k, v) {
  prefs = { ...prefs, [k]: v };
  document.documentElement.dataset[k] = v;
  try { localStorage.setItem(k, v); } catch {}
  listeners.forEach(f => f());
}
const subscribe = f => { listeners.add(f); return () => listeners.delete(f); };
export const usePrefs = () => useSyncExternalStore(subscribe, () => prefs);

function Preview({ board, pieces }) {
  const men = { 1: ['k', 'b'], 6: ['n', 'b'], 9: ['q', 'w'], 14: ['p', 'w'] };
  return <span className="preview" data-board={board} aria-hidden="true">{Array.from({ length: 16 }, (_, i) =>
    <i key={i} className={(Math.floor(i / 4) + i) % 2 ? 'dark' : 'light'}>{men[i] && <Piece type={men[i][0]} color={men[i][1]} set={pieces} />}</i>)}</span>;
}
function Group({ id, title, preview }) {
  const p = usePrefs();
  return <fieldset><legend>{title}</legend><div className="row">{OPTIONS[id].map(([v, label]) =>
    <button type="button" key={v} className={preview ? 'choice' : ''} aria-pressed={p[id] === v} onClick={() => set(id, v)}>{preview?.(v, p)}{label}</button>)}</div></fieldset>;
}
export function Themes() {
  return <div className="stack">
    <section className="card"><Group id="board" title="Доска" preview={(v, p) => <Preview board={v} pieces={p.pieces} />} /></section>
    <section className="card"><Group id="pieces" title="Фигуры" preview={(v, p) => <Preview board={p.board} pieces={v} />} /></section>
    <small>Фигуры: C. M. L. Burnett, A. H. Marroquin, M. Chupin (GPL); neverRare, N. Anzarov (CC BY 4.0); RhosGFX (CC0); A. Luengas (Apache 2.0); D. L. Brown.</small>
  </div>;
}
export default function Settings({ onLogout }) {
  return <section className="card stack">
    <Group id="theme" title="Тема интерфейса" />
    {onLogout && <div><button className="danger" onClick={onLogout}><Icon name="out" />Выйти</button></div>}
  </section>;
}
