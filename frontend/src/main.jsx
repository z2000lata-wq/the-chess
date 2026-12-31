import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, refresh, logout } from './api.js';
import './settings.jsx';
import Icon, { Logo } from './icons.jsx';
import Home from './Home.jsx';
import ModeSelect from './ModeSelect.jsx';
import More from './More.jsx';
import Game from './Game.jsx';
import { read, write, streak } from './data.js';
import './style.css';

function Auth({ reg: initial, onDone, onBack }) {
  const [f, setF] = useState({ email: '', password: '', name: '' }), [reg, setReg] = useState(initial);
  const [err, setErr] = useState(''), [show, setShow] = useState(false), [busy, setBusy] = useState(false);
  const field = (k, label, props) => <label>{label}<input value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} required {...props} /></label>;
  const submit = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    const { name, ...creds } = f;
    try { await api(reg ? '/auth/register' : '/auth/login', 'POST', reg ? f : creds); await onDone(); }
    catch (x) { setErr(x.message); setBusy(false); }
  };
  return <form className="card stack narrow screen" onSubmit={submit}>
    <Logo />
    <div className="grid2">{['Вход', 'Регистрация'].map((t, i) => <button type="button" key={t} aria-pressed={reg === !!i} onClick={() => { setReg(!!i); setErr(''); }}>{t}</button>)}</div>
    {reg && field('name', 'Имя', { minLength: 2, maxLength: 30 })}
    {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
    {field('password', 'Пароль (от 8 символов)', { type: show ? 'text' : 'password', minLength: 8 })}
    <button type="button" onClick={() => setShow(!show)}>{show ? 'Скрыть пароль' : 'Показать пароль'}</button>
    {err && <p className="error" role="alert">{err}</p>}
    <button className="primary" disabled={busy}>{busy ? 'Подождите…' : reg ? 'Зарегистрироваться' : 'Войти'}</button>
    <button type="button" onClick={onBack}>Назад</button>
  </form>;
}
const PAGES = { home: 'Главная', review: 'Разбор', learn: 'Обучение', more: 'Ещё' };
function App() {
  const [me, setMe] = useState(null), [page, setPage] = useState('home'), [tab, setTab] = useState(null);
  const [auth, setAuth] = useState(null), [picking, setPicking] = useState(false), [session, setSession] = useState(null);
  const [days, setDays] = useState(0), [slim, setSlim] = useState(() => read('slim', false));
  const load = async () => { const u = await api('/me'); setMe(u); setDays(streak(u.id)); setAuth(null); };
  useEffect(() => { refresh().then(t => t ? load() : setMe(false)).catch(() => setMe(false)); }, []);
  if (me === null) return <main><p className="card">Загрузка… сервер может просыпаться около минуты</p></main>;
  const go = (p, t = null) => { setTab(t); setPage(p); setPicking(false); setAuth(null); };
  const open = s => { setSession({ ...s, key: Date.now() }); setPicking(false); setPage('home'); };
  const out = () => logout().then(() => { setMe(false); setSession(null); setDays(0); go('home'); });
  const home = page === 'home' && !auth;
  return <div className={`app ${slim ? 'slim' : ''}`}>
    <aside className="sidebar">
      <div className="side-head"><Logo />
        <button className="square collapse" title={slim ? 'Развернуть панель' : 'Свернуть панель'} aria-label={slim ? 'Развернуть панель' : 'Свернуть панель'} aria-expanded={!slim} onClick={() => { write('slim', !slim); setSlim(!slim); }}><Icon name="sidebar" /></button></div>
      <nav aria-label="Разделы">{Object.entries(PAGES).map(([k, v]) => <button key={k} title={v} aria-current={page === k ? 'page' : undefined} onClick={() => go(k)}><Icon name={k === 'more' ? 'menu' : k} /><span>{v}</span></button>)}</nav>
      {!me && <div className="guest"><button className="primary" onClick={() => setAuth('reg')}><Icon name="plus" /><span>Зарегистрироваться</span></button>
        <button onClick={() => setAuth('login')}><Icon name="out" /><span>Войти</span></button></div>}
    </aside>
    <header className="topbar">
      <button aria-label={`Профиль. Серия дней: ${days}`} onClick={() => { go('more', 'profile'); }}><Icon name="more" /><span key={days} className="flame"><Icon name="flame" />{days}</span></button>
      <Logo />
      <button aria-label="Друзья" onClick={() => { go('more', 'friends'); }}><Icon name="friends" /></button>
    </header>
    <main>
      {auth && <Auth key={auth} reg={auth === 'reg'} onDone={load} onBack={() => setAuth(null)} />}
      {session && <div className="screen stack" hidden={!home || picking}>
        <div className="row"><button onClick={() => setSession(null)}><Icon name="prev" />На главную</button></div>
        <Game key={session.key} me={me || null} start={session} onBot={() => open({ kind: 'bot' })} onExit={() => { setSession(null); setPicking(true); }} /></div>}
      {home && !session && <div className="screen">{picking
        ? <ModeSelect me={me} onStart={open} onBack={() => setPicking(false)} onAuth={r => setAuth(r ? 'reg' : 'login')} />
        : <Home me={me} onOpen={(kind, id) => open({ kind, id })} onPlay={() => setPicking(true)} onAuth={r => setAuth(r ? 'reg' : 'login')} />}</div>}
      {!auth && page === 'more' && <div className="screen"><More me={me} tab={tab} setTab={setTab} onLogout={out} onOpen={id => open({ kind: 'review', id })} onAuth={r => setAuth(r ? 'reg' : 'login')} /></div>}
      {!auth && (page === 'review' || page === 'learn') && <div className="screen card soon" key={page}><Icon name={page} size={40} /><h2>{PAGES[page]}</h2><p>В разработке</p></div>}
    </main>
  </div>;
}
createRoot(document.getElementById('root')).render(<App />);
