import { Ratings, Stats, Progress, History } from './Profile.jsx';
import Icon, { Title, Empty, Skeleton } from './icons.jsx';
import { MODES, useStats } from './data.js';

export default function Home({ me, onOpen, onPlay }) {
  const { data, error } = useStats(me);
  return <div className="stack">
    <h1>Главная</h1>
    {!me ? null
    : !data ? (error ? <p className="card error">{error}</p> : <Skeleton />) : <div className="dash">
      <div className="c4 eq"><section className="card"><Title icon="clock">Твои партии</Title>
        {data.active.length ? <div className="list">{data.active.map(g => <button key={g.id} onClick={() => onOpen('resume', g.id)}><span>{MODES[g.time_control]}</span><b>Продолжить</b></button>)}</div>
          : <Empty icon="clock" text="Текущих партий нет" />}</section></div>
      <div className="c8 eq"><Ratings data={data} /></div>
      <div className="c6 eq"><Stats data={data} me={me} /></div>
      <div className="c6 eq"><Progress data={data} /></div>
      <div><History data={data} onOpen={id => onOpen('review', id)} /></div>
    </div>}
    <div className="play"><button className="primary" onClick={onPlay}><Icon name="play" />Играть</button></div>
  </div>;
}
