import { useState } from 'react';
import Icon from './icons.jsx';
import Piece from './pieces.jsx';
import { LEVELS } from './bot.js';
import { MODES, read, write } from './data.js';
// ✱ сервер сейчас поддерживает только первый элемент; остальные требуют доработки бэкенда
const TIMES = {
  blitz: ['3+2', '3 минуты', '5 минут', '5+3'], bullet: ['1 минута', '1+1', '2+1', '30 секунд'],
  rapid: ['10 минут', '10+5', '15+10', '20 минут', '30 минут', '60 минут'], correspondence: ['3 дня', '1 день', '2 дня', '5 дней', '7 дней', '14 дней'],
};
export default function ModeSelect({ me, onStart, onBack, onAuth }) {
  const [tc, setTc] = useState('blitz'), [rival, setRival] = useState(me ? 'online' : 'bot');
  const [level, setLevel] = useState(() => read('botLevel', 2));
  const [color, setColor] = useState(() => read('botColor', 'w'));
  const start = () => rival === 'bot' ? onStart({ kind: 'bot', level, color }) : me ? onStart({ kind: 'online', tc }) : onAuth(false);
  return <div className="stack modes">
    <div className="pagehead"><button className="square" aria-label="Назад" onClick={onBack}><Icon name="prev" /></button><h2>Новая партия</h2></div>
    <div className="grid2" role="group" aria-label="Режим">{Object.keys(TIMES).map(k => <button key={k} aria-pressed={tc === k} onClick={() => setTc(k)}>{MODES[k]}</button>)}</div>
    <section className="card"><h3>{tc === 'correspondence' ? 'Время на ход' : 'Время'}</h3>
      {rival === 'bot' ? <p className="muted">Партия с ботом идёт без часов.</p> : <><div className="grid2">{TIMES[tc].map((t, i) =>
        <button key={t} aria-pressed={i === 0} disabled={i > 0} title={i > 0 ? 'Скоро' : undefined}>{t}</button>)}</div></>}</section>
    <div className="grid2 rivals" role="group" aria-label="Соперник">
      {[['online', 'Случайный соперник'], ['friend', 'Играть с другом', true], ['bot', 'Играть с ботами'], ['coach', 'Играть с тренером', true]].map(([k, label, soon]) =>
        <button key={k} disabled={soon} aria-pressed={rival === k} onClick={() => setRival(k)}><Icon name={{ online: 'search', friend: 'friends', bot: 'play', coach: 'learn' }[k]} />{label}{soon && ' (скоро)'}</button>)}
    </div>
    {rival === 'bot' && <section className="card"><h3>Уровень бота</h3><div className="seg">{LEVELS.map(([name], i) =>
      <button key={name} aria-pressed={level === i} onClick={() => { setLevel(i); write('botLevel', i); }}>{name}</button>)}</div></section>}
    {rival === 'bot' && <section className="card"><h3>Играть за</h3><div className="grid2 pick" role="group" aria-label="Цвет фигур">
      {[['w', 'Белые'], ['b', 'Чёрные']].map(([c, label]) => <button key={c} aria-pressed={color === c} onClick={() => { setColor(c); write('botColor', c); }}><Piece type="k" color={c} />{label}</button>)}</div></section>}
    <button className="primary" onClick={start}><Icon name="play" />Начать партию</button>
  </div>;
}
