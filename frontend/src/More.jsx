import Profile, { Ratings, Stats, Progress, History } from './Profile.jsx';
import Settings, { Themes } from './settings.jsx';
import Icon, { Title, Empty, Skeleton } from './icons.jsx';
import { useStats } from './data.js';

const TABS = {
  profile: ['Профиль', 'more', 'Имя, аватар и рейтинги'], stats: ['Статистика партий', 'stats', 'Победы, поражения и история'],
  progress: ['Статистика прогресса', 'trend', 'График роста рейтинга'], themes: ['Темы', 'themes', 'Доски и фигуры'],
  activity: ['Активность', 'history', 'Дни с партиями'],
  awards: ['Награды', 'awards', 'Скоро'], friends: ['Друзья', 'friends', 'Скоро'], settings: ['Настройки', 'settings', 'Тема интерфейса и выход'],
};
const TONES = { profile: '#8a2f2f', stats: '#8f4a22', progress: '#7d2a4c', themes: '#5e3170', activity: '#96602a', awards: '#8c6a1f', friends: '#2f4f78', settings: '#55505a' };
export default function More({ me, tab, setTab, onLogout, onAuth, onOpen }) {
  const { data, error } = useStats(me);
  const needsData = ['profile', 'stats', 'progress', 'activity'].includes(tab);
  const body = () => {
    if (needsData && !me) return <div className="card"><Empty icon="more" text="Этот раздел доступен после входа"><button className="primary" onClick={() => onAuth(false)}>Войти</button></Empty></div>;
    if (needsData && !data) return error ? <p className="card error">{error}</p> : <Skeleton />;
    if (tab === 'profile') return <div className="dash"><div className="c6"><Profile me={me} onLogout={onLogout} /></div><div className="c6"><Ratings data={data} /></div></div>;
    if (tab === 'stats') return <div className="dash"><div className="c6"><Stats data={data} me={me} /></div><div className="c6"><History data={data} onOpen={onOpen} /></div></div>;
    if (tab === 'progress') return <div className="dash"><div className="c8"><Progress data={data} /></div><div className="c4"><Ratings data={data} /></div></div>;
    if (tab === 'activity') return <div className="card"><Title icon="history">Последние 28 дней</Title><div className="days">{Array.from({ length: 28 }, (_, i) => {
      const day = new Date(Date.now() - (27 - i) * 864e5).toLocaleDateString('sv'), n = data.heatmap.find(d => d.day === day)?.n || 0;
      return <span key={day} className={n ? 'on' : ''} title={`${day}: партий ${n}`}>{day.slice(8)}</span>; })}</div></div>;
    if (tab === 'themes') return <Themes />;
    if (tab === 'settings') return <Settings onLogout={me && onLogout} />;
    return <div className="card"><Title icon={TABS[tab][1]}>{TABS[tab][0]}</Title><Empty icon={TABS[tab][1]} text="Раздел в разработке" /></div>;
  };
  if (!TABS[tab]) return <div className="stack">
    <h1>Ещё</h1>
    <div className="menu">{Object.entries(TABS).map(([k, [label, icon, text]]) => <button key={k} style={{ '--tone': TONES[k] }} onClick={() => setTab(k)}>
      <i className="plate"><Icon name={icon} size={32} /></i><span><b>{label}</b><small>{text}</small></span></button>)}</div>
  </div>;
  return <div className="stack">
    <div className="pagehead"><button className="square" aria-label="Назад к разделам" onClick={() => setTab(null)}><Icon name="prev" /></button><h2>{TABS[tab][0]}</h2></div>
    <div className="screen" key={tab}>{body()}</div>
  </div>;
}
