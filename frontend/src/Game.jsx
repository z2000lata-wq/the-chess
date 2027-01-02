import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import Board, { replay } from './Board.jsx';
import { read, write } from './data.js';
import Icon from './icons.jsx';
import Mark, { Legend } from './Mark.jsx';
import { botMove, LEVELS } from './bot.js';
import { api, refresh } from './api.js';

const REASONS = { checkmate: 'мат', timeout: 'время вышло', resign: 'соперник или вы сдались', draw: 'ничья по правилам', agreement: 'ничья по согласию' };
const clock = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s >= 3600) return `${Math.floor(s / 86400)}д ${Math.floor(s % 86400 / 3600)}ч`;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
function Player({ name, sub, rating, avatar, ms, turn }) {
  const low = ms == null ? '' : ms < 10000 ? 'danger' : ms < 30000 ? 'warn' : '';
  return <div className={`card player ${turn ? 'turn' : ''}`}>
    <span className="avatar">{avatar ? <img src={avatar} alt="" /> : name[0]}</span>
    <span className="grow"><b>{name}</b><small>{sub || (rating ? `${Math.round(rating.rating)} ±${Math.round(rating.rd)}` : 'рейтинг —')}</small></span>
    <span className={`clock ${turn ? low : ''}`}>{ms == null ? '∞' : clock(ms)}</span>
  </div>;
}

export default function Game({ me, start, onExit, onBot }) {
  const [premove, setPremove] = useState(null), [draw, setDraw] = useState(null);
  const [offer, setOffer] = useState(false), since = useRef(Date.now());
  const level = useRef(start.level ?? read('botLevel', 2)).current;
  const want = useRef(start.id), skip = useRef(new Set());
  const bot = useRef(new Chess()), ws = useRef(), list = useRef(), known = useRef();
  const [botMoves, setBotMoves] = useState([]), [online, setOnline] = useState(null), [tc, setTc] = useState(start.tc || 'blitz');
  const [gameTc, setGameTc] = useState(), [ratings, setRatings] = useState([]), [note, setNote] = useState('');
  const [searching, setSearching] = useState(false), [confirm, setConfirm] = useState(false), [closed, setClosed] = useState(false);
  const [, tick] = useState(0);
  const [view, setView] = useState(null), total = useRef(0);
  const send = m => ws.current?.readyState === 1 && ws.current.send(JSON.stringify(m));
  const loadRatings = () => api('/me/stats').then(s => setRatings(s.ratings)).catch(() => {});

  useEffect(() => {
    let dead = false;
    if (!me || start.kind === 'bot') return;
    loadRatings();
    refresh().then(token => {
      if (dead) return;
      const s = ws.current = new WebSocket(import.meta.env.VITE_WS_URL);
      s.onopen = () => s.send(JSON.stringify({ token }));
      s.onclose = () => !dead && setNote('Связь потеряна, обновите страницу');
      s.onmessage = async ({ data }) => {
        const m = JSON.parse(data);
        if (m.type === 'ready') {
          if (want.current) send({ type: 'join', gameId: want.current });
          else {
            (await api('/me/games/active')).forEach(a => skip.current.add(a.id));
            send({ type: 'queue', tc: start.tc }); since.current = Date.now(); setSearching(true);
          }
        }
        if (m.type === 'state') {
          if (want.current ? m.gameId !== want.current : skip.current.has(m.gameId)) return;
          if (!want.current && m.status !== 'active') return;
          want.current = m.gameId; setOffer(false);
          if (start.kind === 'review') setClosed(true);
          setOnline(m); setSearching(false); setNote('');
          if (m.status !== 'active') loadRatings();
          else if (known.current !== m.gameId) {
            known.current = m.gameId; setClosed(false); setView(null);
            api('/me/games/active').then(a => setGameTc(a.find(g => g.id === m.gameId)?.time_control));
          }
        }
        if (m.type === 'offer_bot') setOffer(true);
        if (m.type === 'draw_offer' && m.gameId === want.current) setDraw('in');
        if (m.type === 'draw_declined' && m.gameId === want.current) { setDraw(null); setNote('Ничья отклонена'); }
        if (m.type === 'state' && m.status !== 'active') setDraw(null);
        if (m.type === 'error') setNote(m.error);
      };
    });
    const timer = setInterval(() => tick(n => n + 1), 250);
    return () => { dead = true; clearInterval(timer); ws.current?.close(); };
  }, [me?.id]);

  const moves = online ? online.moves : botMoves;
  const chess = replay(moves);
  const botSide = useRef(start.color ?? read('botColor', 'w')).current;
  const color = online ? (online.black === me?.id ? 'b' : 'w') : start.kind === 'bot' ? botSide : 'w';
  const active = online?.status === 'active';
  const over = online ? !active : chess.isGameOver();
  total.current = moves.length;
  // значки: только игра с ботом и разбор из истории; в онлайн-партиях их нет
  const showMarks = start.kind === 'bot' || (start.kind === 'review' && !!online && !active);
  const [marks, setMarks] = useState({}), worker = useRef(), asked = useRef(new Set());
  useEffect(() => { // один воркер на всю партию
    const w = worker.current = new Worker(new URL('./classify.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => setMarks(m => ({ ...m, [data.key]: data.result }));
    return () => { w.terminate(); asked.current.clear(); };
  }, []);
  useEffect(() => { // отправляем только новые ходы
    if (!showMarks) return;
    const c = new Chess();
    moves.forEach((san, i) => {
      const before = c.fen();
      c.move(san);
      const key = moves.slice(0, i + 1).join(' ');
      if (asked.current.has(key)) return;
      asked.current.add(key);
      worker.current.postMessage({ key, before, san, after: c.fen(), history: moves.slice(0, i) });
    });
  }, [showMarks, moves.join(' ')]);
  const markAt = i => showMarks && i >= 0 ? marks[moves.slice(0, i + 1).join(' ')] : null;
  const live = view === null || view >= moves.length;
  const ply = live ? moves.length : view;
  const go = n => setView(n >= total.current ? null : Math.max(0, n));
  useEffect(() => { if (live && list.current) list.current.scrollTop = list.current.scrollHeight; }, [moves.length, live]);
  useEffect(() => {
    const onKey = e => {
      if (!list.current?.offsetParent || e.target.closest('input, select, textarea') || e.altKey || e.ctrlKey || e.metaKey) return;
      const step = { ArrowLeft: v => v - 1, ArrowRight: v => v + 1, Home: () => 0, End: () => total.current }[e.key];
      if (!step) return;
      e.preventDefault();
      setView(v => { const n = step(v ?? total.current); return n >= total.current ? null : Math.max(0, n); });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const cell = i => moves[i] ? <button className="ply" aria-current={ply === i + 1 ? 'step' : undefined} onClick={() => go(i + 1)}>{moves[i]}<Mark mark={markAt(i)} /></button> : <span />;


  const move = (from, to) => {
    if (online) {
      if (draw === 'in') setDraw(null);
      return send({ type: 'move', gameId: online.gameId, from, to });
    }
    const c = bot.current;
    c.move({ from, to, promotion: 'q' });
    setBotMoves(c.history());
    if (c.history().length === (botSide === 'w' ? 1 : 2)) write(`bots:${me?.id}`, read(`bots:${me?.id}`, 0) + 1); // считаем начатые партии
  };
  // бот ходит, когда его очередь, в том числе первым, если игрок выбрал чёрных
  useEffect(() => {
    const c = bot.current;
    if (start.kind !== 'bot' || online || c.isGameOver() || c.turn() === botSide) return;
    const timer = setTimeout(() => {
      const m = botMove(c, level);
      if (m) c.move(m);
      setBotMoves(c.history());
    }, 900);
    return () => clearTimeout(timer);
  }, [botMoves, online]);
  // предход: выполняем, когда наступила наша очередь и ход легален
  useEffect(() => {
    if (!premove) return;
    if (over) return setPremove(null);
    if (chess.turn() !== color) return;
    if (chess.moves({ square: premove.from, verbose: true }).some(m => m.to === premove.to)) move(premove.from, premove.to);
    setPremove(null);
  }, [moves.length, over, premove]);
  const playBot = () => { setPremove(null); setDraw(null); send({ type: 'cancel' }); bot.current = new Chess(); setBotMoves([]); setOnline(null); setView(null); setSearching(false); setClosed(false); setNote(''); };
  const find = () => {
    setPremove(null); setDraw(null);
    skip.current.add(want.current); want.current = null;
    send({ type: 'queue', tc: gameTc || tc }); since.current = Date.now();
    setOnline(null); setView(null); setOffer(false); setSearching(true); setClosed(true); setNote('');
  };
  const cancel = () => { send({ type: 'cancel' }); setSearching(false); setNote(''); };

  const left = c => {
    if (!online) return null;
    const ms = c === 'w' ? online.whiteMs : online.blackMs;
    return active && chess.turn() === c ? ms - Math.max(0, Date.now() - Date.parse(online.turnStartedAt)) : ms;
  };
  const player = c => {
    const mine = c === color;
    return <Player name={mine ? me?.name || 'Вы' : online ? (c === 'w' ? online.whiteName : online.blackName) || 'Соперник' : `Бот · ${LEVELS[level][0]}`}
      sub={!mine && !online ? `уровень ${level + 1} из ${LEVELS.length}` : null} avatar={mine ? me?.avatar : null}
      rating={mine && ratings.find(r => r.time_control === gameTc)} ms={left(c)} turn={!over && chess.turn() === c} />;
  };
  const result = online ? online.result : chess.isCheckmate() ? (chess.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2';
  const title = result === '1/2-1/2' ? 'Ничья' : (result === '1-0') === (color === 'w') ? 'Победа!' : 'Поражение';
  const badge = chess.isCheckmate() ? 'Мат!' : over ? title : chess.inCheck() ? 'Шах!' : '';

  // Пока онлайн-партии нет, доску не показываем: локальный бот запускается только по выбору игрока
  if (start.kind !== 'bot' && !online) {
    const queued = searching || start.kind === 'online';
    return <div className="card stack narrow" style={{ textAlign: 'center' }} role="status">
      <h2>{queued ? 'Ищем соперника…' : 'Загрузка партии…'}</h2>
      {searching && <span className="clock">{clock(Date.now() - since.current)}</span>}
      {offer && <>
        <p>Соперник пока не найден. Сыграть с ботом?</p>
        <div className="grid2"><button className="primary" onClick={() => { cancel(); onBot(); }}>Играть с ботом</button>
          <button onClick={() => setOffer(false)}>Ждать дальше</button></div></>}
      {note && <p className="note" role="alert">{note}</p>}
      <button onClick={() => { cancel(); onExit(); }}>{queued ? 'Отменить поиск' : 'Назад'}</button>
    </div>;
  }

  return <div className="game">
    <section className="stage">
      {player(color === 'w' ? 'b' : 'w')}
      <Board moves={moves.slice(0, ply)} flip={color === 'b'} own={over || !live ? null : color} premove={premove} onPremove={setPremove} onMove={move} marks={[markAt(ply - 2), markAt(ply - 1)]} />
      {player(color)}
    </section>
    <aside className="card side">
      <div className="row" role="status"><b className="grow">{over ? `Итог ${result}` : `Ход ${chess.turn() === 'w' ? 'белых' : 'чёрных'}`}</b>{badge && <span className="badge">{badge}</span>}</div>
      <ol className="moves" ref={list}>{!moves.length && <li className="none">Ходы появятся здесь</li>}{Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) =>
        <li key={i}><span>{i + 1}.</span>{cell(2 * i)}{cell(2 * i + 1)}</li>)}</ol>
      {showMarks && <div className="row"><small className="grow">Значки ходов</small><Legend /></div>}
      <div className="history">
        {[['first', 'В начало', 0], ['prev', 'Ход назад', ply - 1], ['next', 'Ход вперёд', ply + 1], ['last', 'В конец', moves.length]].map(([icon, label, n], i) =>
          <button className="icon" key={label} aria-label={label} title={label} disabled={i < 2 ? ply === 0 : live} onClick={() => go(n)}><Icon name={icon} /></button>)}
      </div>
      {!live && <p className="viewing" role="status">Просмотр: ход {ply} из {moves.length} (полуходы) <button className="link" onClick={() => setView(null)}>Вернуться к текущей позиции</button></p>}
      {note && <p className="note" role="alert">{note}</p>}
      {active ? <div className="row">
        <button className="danger" onClick={() => { if (confirm) send({ type: 'resign', gameId: online.gameId }); setConfirm(!confirm); }}><Icon name="flag" />{confirm ? 'Точно сдаться?' : 'Сдаться'}</button>
        {confirm && <button onClick={() => setConfirm(false)}>Отмена</button>}
        {draw === 'in' ? <div className="stack" role="alertdialog" aria-label="Предложение ничьей"><p>Соперник предлагает ничью</p><div className="row">
          <button className="primary" onClick={() => send({ type: 'draw_accept', gameId: online.gameId })}>Принять</button>
          <button onClick={() => { send({ type: 'draw_decline', gameId: online.gameId }); setDraw(null); }}>Отклонить</button></div></div>
          : <button disabled={draw === 'sent'} onClick={() => { send({ type: 'offer_draw', gameId: online.gameId }); setDraw('sent'); setNote(''); }}><Icon name="half" />{draw === 'sent' ? 'Ничья предложена' : 'Предложить ничью'}</button>}
      </div> : <div className="row">
        {start.kind === 'bot' && <button onClick={playBot}><Icon name="plus" />Новая игра с ботом</button>}
        <button onClick={onExit}><Icon name="themes" />Выбрать режим</button>
      </div>}
    </aside>
    {over && !closed && <div className="overlay" onKeyDown={e => e.key === 'Escape' && setClosed(true)}>
      <div className="card modal" role="dialog" aria-modal="true" aria-label="Результат партии">
        <h2>{title}</h2><p className="muted">{result} · {online ? REASONS[online.reason] || online.reason : chess.isCheckmate() ? 'мат' : 'ничья'}</p>
        <button className="primary" autoFocus onClick={online ? find : playBot}>{online ? 'Ещё партия' : 'Реванш'}</button>
        <button onClick={() => setClosed(true)}>Закрыть</button>
      </div></div>}
  </div>;
}
