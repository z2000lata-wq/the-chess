import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { q, redis } from './infra.js';
const { JWT_ACCESS_SECRET: A, JWT_REFRESH_SECRET: R, NODE_ENV } = process.env;
const TTL = 30 * 86400;
export const verifyAccess = t => jwt.verify(t, A, { algorithms: ['HS256'] }).sub;
export async function issue(reply, userId) {
  const jti = randomUUID();
  await redis.set(`rt:${jti}`, userId, 'EX', TTL);
  reply.setCookie('rt', jwt.sign({ sub: userId, jti }, R, { expiresIn: TTL }),
    { httpOnly: true, secure: NODE_ENV === 'production', sameSite: 'strict', path: '/api/auth', maxAge: TTL });
  return { accessToken: jwt.sign({ sub: userId }, A, { expiresIn: '15m' }) };
}
// одноразовый refresh: повторное использование не пройдёт
export async function consume(token) {
  try { const p = jwt.verify(token, R, { algorithms: ['HS256'] });
    const id = await redis.getdel(`rt:${p.jti}`);
    // сессии, выданные до смены пароля, недействительны
    const [u] = id ? await q('select 1 from users where id=$1 and (password_changed_at is null or password_changed_at<=to_timestamp($2))', [id, p.iat]) : [];
    return u ? id : null;
  }
  catch { return null; }
}
export async function requireAuth(req, reply) {
  try {
    const id = verifyAccess(req.headers.authorization?.replace('Bearer ', ''));
    [req.user] = await q('select id,email,name,avatar,settings,role from users where id=$1', [id]);
  } catch { req.user = undefined; }
  if (!req.user) return reply.code(401).send({ error: 'Требуется вход' });
}
export async function requireAdmin(req, reply) {
  if (req.user?.role !== 'admin') return reply.code(403).send({ error: 'Нет доступа' });
}
