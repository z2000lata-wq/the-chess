import { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { api } from './api.js';
import { MODES, read } from './data.js';
import { usePrefs } from './settings.jsx';
import Icon, { Title, Empty } from './icons.jsx';

export function Ratings({ data }) {

  const played = data.ratings.filter(r => r.games_count);
  const total = played.length ? Math.round(played.reduce((a, r) => a + r.rating, 0) / played.length) : '—';
  return <section className="card"><Title icon="awards">Рейтинги</Title><div className="tiles">
    <div className="tile accent"><small>Общий</small><strong>{total}</strong></div>
    {data.ratings.map(r => <div className="tile" key={r.time_control}><small>{MODES[r.time_control]}</small><strong>{Math.round(r.rating)}</strong><small>±{Math.round(r.rd)}</small></div>)}
  </div></section>;
}
const outcome = g => g.result === '1/2-1/2' ? 'Ничья' : (g.result === '1-0') === g.is_white ? 'Победа' : 'Поражение';
export function Stats({ data, me }) {
  const { wins, losses, draws } = data.totals;
  return <section className="card scroll"><Title icon="stats">Статистика партий</Title>
    <p>Всего: {wins + losses + draws} · побед: {wins} · поражений: {losses} · ничьих: {draws}</p>
    <table><thead><tr><th>Режим</th><th>Победы</th><th>Поражения</th><th>Ничьи</th></tr></thead>
      <tbody>{Object.entries(MODES).map(([k, label]) => { const list = data.games.filter(g => g.time_control === k); return <tr key={k}><td>{label}</td>
        {['Победа', 'Поражение', 'Ничья'].map(o => <td key={o}>{list.filter(g => outcome(g) === o).length}</td>)}</tr>; })}</tbody></table>
    <p>Партий с ботами на этом устройстве: {read(`bots:${me.id}`, 0)}</p>
  </section>;
}
export function Progress({ data }) {
  const { theme } = usePrefs(), [tc, setTc] = useState(data.history.at(-1)?.time_control || 'blitz'), ref = useRef();
  const played = data.history.filter(h => h.time_control === tc);
  const rows = played.length === 1 ? [{ rating: 1500, rd: 350 }, ...played] : played; // из одной точки линию не построить
  const diff = rows.length ? Math.round(rows.at(-1).rating - 1500) : 0;
  useEffect(() => {
    if (!rows.length) return;
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const line = (f, extra) => ({ data: rows.map(f), borderColor: css('--ink'), pointRadius: 3, ...extra });
    const axis = { ticks: { color: css('--muted') }, grid: { color: css('--line') } };
    const chart = new Chart(ref.current, { type: 'line', data: { labels: rows.map(r => r.created_at ? new Date(r.created_at).toLocaleDateString('ru') : 'Старт'),
      datasets: [line(r => r.rating), line(r => r.rating + r.rd, { borderWidth: 0, fill: '+1', backgroundColor: css('--band') }), line(r => r.rating - r.rd, { borderWidth: 0 })] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: axis, y: axis } } });
    return () => chart.destroy();
  }, [data, tc, theme]);
  return <section className="card"><Title icon="trend">Статистика прогресса</Title>
    <div className="seg">{['blitz', 'bullet', 'rapid', 'classical'].map(k => <button key={k} aria-pressed={tc === k} onClick={() => setTc(k)}>{MODES[k]}</button>)}</div>
    {rows.length ? <><p>Изменение с начала: {diff > 0 && '+'}{diff}</p><div className="chart"><canvas ref={ref} role="img" aria-label="График рейтинга" /></div></>
      : <Empty icon="trend" text="В этом режиме ещё нет рейтинговых партий" />}</section>;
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
