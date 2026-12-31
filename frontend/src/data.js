import { useEffect, useState } from 'react';
import { api } from './api.js';
export const MODES = { blitz: 'Блиц', bullet: 'Пуля', rapid: 'Рапид', correspondence: 'Заочные', classical: 'Классика' };
export const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
export const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
// серия заходов и партии с ботом хранятся на этом устройстве
export function streak(id) {
  const day = d => new Date(Date.now() - d * 864e5).toLocaleDateString('sv');
  const s = read(`streak:${id}`, {});
  const n = s.day === day(0) ? s.n : s.day === day(1) ? s.n + 1 : 1;
  write(`streak:${id}`, { day: day(0), n });
  return n;
}
export function useStats(me) {
  const [data, setData] = useState(null), [error, setError] = useState('');
  useEffect(() => {
    if (!me) return;
    Promise.all([api('/me/stats'), api('/me/games/active')]).then(([s, active]) => setData({ ...s, active })).catch(e => setError(e.message));
  }, [me?.id]);
  return { data, error };
}
