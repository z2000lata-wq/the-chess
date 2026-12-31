import Profile, { Ratings, Stats, Progress, History } from './Profile.jsx';
import Settings, { Themes } from './settings.jsx';
import Icon, { Title, Empty, Skeleton } from './icons.jsx';
import { useStats } from './data.js';

const TABS = {
  profile: ['Профиль', 'more', 'Имя, аватар и рейтинги'], stats: ['Статистика партий', 'stats', 'Победы, поражения и история'],
  progress: ['Статистика прогресса', 'trend', 'График роста рейтинга'], themes: ['Темы', 'themes', 'Доски и фигуры'],
  awards: ['Награды', 'awards', 'Скоро'], friends: ['Друзья', 'friends', 'Скоро'], settings: ['Настройки', 'settings', 'Тема интерфейса и выход'],
};
export default function More({ me, tab, setTab, onLogout, onAuth, onOpen }) {
  const { data, error } = useStats(me);
  const needsData = ['profile', 'stats', 'progress'].includes(tab);
  const body = () => {
    if (needsData && !me) return <div className="card"><Empty icon="more" text="Этот раздел доступен после входа"><button className="primary" onClick={() => onAuth(false)}>Войти</button></Empty></div>;
    if (needsData && !data) return error ? <p className="card error">{error}</p> : <Skeleton />;
    if (tab === 'profile') return <div className="dash"><div className="c6"><Profile me={me} onLogout={onLogout} /></div><div className="c6"><Ratings data={data} /></div></div>;
    if (tab === 'stats') return <div className="dash"><div className="c6"><Stats data={data} me={me} /></div><div className="c6"><History data={data} onOpen={onOpen} /></div></div>;
    if (tab === 'progress') return <div className="dash"><div className="c8"><Progress data={data} /></div><div className="c4"><Ratings data={data} /></div></div>;
    if (tab === 'themes') return <Themes />;
    if (tab === 'settings') return <Settings onLogout={me && onLogout} />;
    return <div className="card"><Title icon={TABS[tab][1]}>{TABS[tab][0]}</Title><Empty icon={TABS[tab][1]} text="Раздел в разработке" /></div>;
  };
  if (!TABS[tab]) return <div className="stack">
    <h1>Ещё</h1>
    <div className="menu">{Object.entries(TABS).map(([k, [label, icon, text]]) => <button key={k} onClick={() => setTab(k)}>
      <Icon name={icon} size={24} /><span><b>{label}</b><small>{text}</small></span></button>)}</div>
  </div>;
  return <div className="stack">
    <div className="pagehead"><button className="square" aria-label="Назад к разделам" onClick={() => setTab(null)}><Icon name="prev" /></button><h2>{TABS[tab][0]}</h2></div>
    <div className="screen" key={tab}>{body()}</div>
  </div>;
}
