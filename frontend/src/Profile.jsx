import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Chart from 'chart.js/auto';
import { api } from './api.js';
import { MODES, read } from './data.js';
import { usePrefs } from './settings.jsx';
import Icon, { Title, Empty } from './icons.jsx';

function Glicko({ onClose }) {
  useEffect(() => {
    const esc = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  return createPortal(<div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
    <div className="card modal info" role="dialog" aria-modal="true" aria-label="О рейтинге Glicko-2">
      <div className="row"><h3 className="grow">Рейтинг Glicko-2</h3><button className="square" autoFocus aria-label="Закрыть" onClick={onClose}><Icon name="close" /></button></div>
      <p><b>Рейтинг</b> показывает оценку вашей силы игры.</p>
      <p><b>RD</b> показывает, насколько эта оценка неточна. Настоящая сила с вероятностью около 95% лежит в пределах рейтинг ± 2·RD. Чем меньше RD, тем точнее.</p>
      <p><b>Волатильность</b> отражает, насколько стабильны ваши результаты.</p>
      <p>Старт: 1500, RD 350. У пули, блица, рапида и классики свои рейтинги. Они обновляются после каждой партии, а без игр RD постепенно растёт. Заочные партии на рейтинг не влияют.</p>
    </div></div>, document.body);
}
export function Ratings({ data }) {
  const [help, setHelp] = useState(false);
  const played = data.ratings.filter(r => r.games_count);
  const total = played.length ? Math.round(played.reduce((a, r) => a + r.rating, 0) / played.length) : '—';
  return <section className="card"><Title icon="awards">Рейтинги</Title><div className="tiles">
    <div className="tile accent"><small>Общий</small><strong>{total}</strong></div>
    {data.ratings.map(r => <div className="tile" key={r.time_control}><small>{MODES[r.time_control]}</small><strong>{Math.round(r.rating)}{r.games_count < 10 && '?'}</strong><small>±{Math.round(r.rd)}</small></div>)}
  </div><button className="square help" aria-label="Что такое рейтинг Glicko-2" onClick={() => setHelp(true)}><Icon name="help" /></button>
    {help && <Glicko onClose={() => setHelp(false)} />}</section>;
}
const outcome = g => g.result === '1/2-1/2' ? 'Ничья' : (g.result === '1-0') === g.is_white ? 'Победа' : 'Поражение';
export function Stats({ data, me }) {
  const { wins, losses, draws } = data.totals;
  return <section className="card scroll"><Title icon="stats">Статистика партий</Title>
    <p>Всего: {wins + losses + draws} · побед: {wins} · поражений: {losses} · ничьих: {draws}</p>
    <table><thead><tr><th>Режим</th><th>Победы</th><th>Поражения</th><th>Ничьи</th></tr></thead>
      <tbody>{Object.entries(MODES).map(([k, label]) => { const list = data.games.filter(g => g.time_control === k); return <tr key={k}><td>{label}</td>
        {['Победа', 'Поражение', 'Ничья'].map(o => <td key={o}>{list.filter(g => outcome(g) === o).length}</td>)}</tr>; })}</tbody></table>
    <p>Партий с ботами на этом устройстве: {read(`bots:${me.id}`, 0)} · пройдено обучения: 0</p></section>;
}
export function Progress({ data }) {
  const { theme } = usePrefs(), [tc, setTc] = useState('blitz'), ref = useRef();
  const rows = data.history.filter(h => h.time_control === tc);
  const diff = rows.length ? Math.round(rows.at(-1).rating - 1500) : 0;
  useEffect(() => {
    if (!rows.length) return;
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const line = (f, extra) => ({ data: rows.map(f), borderColor: css('--ink'), pointRadius: rows.length < 2 ? 3 : 0, ...extra });
    const axis = { ticks: { color: css('--muted') }, grid: { color: css('--line') } };
    const chart = new Chart(ref.current, { type: 'line', data: { labels: rows.map(r => new Date(r.created_at).toLocaleDateString('ru')),
      datasets: [line(r => r.rating), line(r => r.rating + r.rd, { borderWidth: 0, fill: '+1', backgroundColor: css('--band') }), line(r => r.rating - r.rd, { borderWidth: 0 })] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: axis, y: axis } } });
    return () => chart.destroy();
  }, [data, tc, theme]);
  return <section className="card"><Title icon="trend">Статистика прогресса</Title>
    <div className="seg">{['blitz', 'bullet', 'rapid', 'classical'].map(k => <button key={k} aria-pressed={tc === k} onClick={() => setTc(k)}>{MODES[k]}</button>)}</div>
    {rows.length ? <><p>Изменение с начала: {diff > 0 && '+'}{diff}</p><div className="chart"><canvas ref={ref} role="img" aria-label="График рейтинга" /></div></>
      : <Empty icon="trend" text="График появится после первой рейтинговой партии" />}</section>;
}
export function History({ data, onOpen }) {
  return <section className="card"><Title icon="history">История партий</Title>
    {!data.games.length && <Empty icon="history" text="Сыгранных партий пока нет" />}
    <div className="list">{data.games.map(g => <button key={g.id} onClick={() => onOpen(g.id)}>
      <span>{new Date(g.ended_at).toLocaleDateString('ru')} · {MODES[g.time_control]}</span><b>{outcome(g)}</b><Icon name="next" /></button>)}</div></section>;
}
export default function Profile({ me, onLogout }) {
  const [name, setName] = useState(me.name), [avatar, setAvatar] = useState(me.avatar || ''), [note, setNote] = useState('');
  const save = e => { e.preventDefault(); api('/me', 'PATCH', { name, avatar }).then(() => setNote('Сохранено')).catch(x => setNote(x.message)); };
  return <form className="card stack" onSubmit={save}>
    <div className="row"><span className="avatar">{avatar ? <img src={avatar} alt="" /> : name[0]}</span><div className="who grow"><b>{name}</b><small>{me.email}{me.role === 'admin' && ' · администратор'}</small></div></div>
    <label>Имя<input value={name} onChange={e => setName(e.target.value)} minLength="2" maxLength="30" required /></label>
    <label>Ссылка на аватар<input type="url" value={avatar} onChange={e => setAvatar(e.target.value)} placeholder="https://…" /></label>
    {note && <p role="status">{note}</p>}
    <div className="row"><button className="primary">Сохранить</button><button type="button" className="danger" onClick={onLogout}><Icon name="out" />Выйти</button></div>
  </form>;
}
