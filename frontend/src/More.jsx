import Profile, { Ratings, Stats, Progress, History } from './Profile.jsx';
import Settings, { Themes } from './settings.jsx';
import Icon, { Title, Empty, Skeleton } from './icons.jsx';
import { useStats } from './data.js';

const TABS = { profile: ['Профиль', 'more'], stats: ['Статистика партий', 'stats'], progress: ['Статистика прогресса', 'trend'], themes: ['Темы', 'themes'], awards: ['Награды', 'awards'], friends: ['Друзья', 'friends'], settings: ['Настройки', 'settings'] };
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
  return <div className="stack">
    <h1>Ещё</h1>
    <div className="tabsbar">{Object.entries(TABS).map(([k, [label, icon]]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}><Icon name={icon} />{label}</button>)}</div>
    <div className="screen" key={tab}>{body()}</div>
  </div>;
}
