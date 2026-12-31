const d = {
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 15a3 3 0 100-6 3 3 0 000 6z', eyeoff: 'M3 3l18 18M10 5c7-1 12 7 12 7l-3 4M6 7c-3 2-4 5-4 5s4 7 10 7l4-1',
  menu: 'M4 6h16M4 12h16M4 18h16', sidebar: 'M4 5h16v14H4zM9 5v14', close: 'M6 6l12 12M18 6L6 18', help: 'M9 9a3 3 0 115 2c-1 1-2 1.5-2 3M12 18h.01',
  stats: 'M4 20V11M10 20V4M16 20v-6M21 20H3', trend: 'M3 17l6-6 4 4 8-8M15 7h6v6', history: 'M4 12a8 8 0 108-8 8 8 0 00-7 4M5 3v5h5M12 8v5l3 2',
  awards: 'M12 14a6 6 0 100-12 6 6 0 000 12zM9 13l-2 9 5-3 5 3-2-9', settings: 'M4 7h10M18 7h2M16 5v4M4 17h2M10 17h10M8 15v4',
  themes: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4', plus: 'M12 5v14M5 12h14', flag: 'M5 21V4h13l-3 4 3 4H5', half: 'M5 9h14M5 15h14',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', more: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-8 15-8 16 0',
  friends: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c1-7 13-7 14 0M16 5a3 3 0 010 6M18 15c3 1 4 3 4 5',
  flame: 'M12 3c1 5 6 6 6 11a6 6 0 01-12 0c0-3 2-4 3-6 1 2 2 2 2 2s2-3 1-7z',
  logo: 'M4 4h16v16H4zM4 12h16M12 4v16', play: 'M7 5l12 7-12 7z', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-8 15-8 16 0',
  review: 'M4 20V10M10 20V4M16 20v-7M3 20h18', learn: 'M4 5h6l2 2 2-2h6v14h-6l-2 2-2-2H4zM12 7v14',
  out: 'M10 4H4v16h6M14 8l4 4-4 4M9 12h9', first: 'M6 5v14M18 6l-7 6 7 6', prev: 'M15 6l-7 6 7 6', next: 'M9 6l7 6-7 6', last: 'M18 5v14M6 6l7 6-7 6',
};
export default function Icon({ name, size = 20 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d[name]} /></svg>;
}
export function Logo() {
  return <span className="logo"><svg viewBox="0 0 45 45" width="32" height="32" aria-hidden="true"><path fill="currentColor" d="M13 37c0-10 8-12 9-16l-9 4-3-6 11-10V5l5 4c10 3 12 16 7 28z" /></svg><span>the-Chess</span></span>;
}
export const Title = ({ icon, children }) => <h3 className="title"><Icon name={icon} />{children}</h3>;
export const Empty = ({ icon, text, children }) => <div className="empty"><Icon name={icon} size={32} /><p>{text}</p>{children}</div>;
export const Skeleton = () => <div className="dash" aria-busy="true" aria-label="Загрузка">{['c4', 'c8', 'c6', 'c6'].map((c, i) => <div key={i} className={c}><div className="card skeleton" /></div>)}</div>;
