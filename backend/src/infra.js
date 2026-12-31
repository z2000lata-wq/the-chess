import pg from 'pg';
import Redis from 'ioredis';
for (const k of ['DATABASE_URL','REDIS_URL','JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','FRONTEND_ORIGIN'])
  if (!process.env[k]) throw new Error(`Не задана переменная ${k}`);
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
pool.on('error', e => console.error('pg', e.message));
export const q = async (sql, args) => (await pool.query(sql, args)).rows;
export async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('begin'); const r = await fn(c); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback'); throw e; }
  finally { c.release(); }
}
export const redis = new Redis(process.env.REDIS_URL);
redis.on('error', e => console.error('redis', e.message));
// Этап 3: BullMQ + Stockfish. На MVP ничего не ставим в очередь.
export async function enqueueAnalysis(_gameId) {}
