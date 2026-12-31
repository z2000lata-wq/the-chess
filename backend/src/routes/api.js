import argon2 from 'argon2';
import { q, tx } from '../infra.js';
import { issue, consume, requireAuth, requireAdmin } from '../auth.js';

const str = (min, max) => ({ type: 'string', minLength: min, maxLength: max });
const body = (required, properties) => ({ body: { type: 'object', required, additionalProperties: false, properties } });
const creds = { email: { ...str(3, 254), format: 'email' }, password: str(8, 128) };
const limited = { max: 5, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: r => `login:${r.body.email.toLowerCase()}` };

export default async function api(app) {
  app.post('/auth/register', { schema: body(['email','password','name'], { ...creds, name: str(2, 30) }) }, async (req, reply) => {
    const { email, password, name } = req.body;
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const id = await tx(async c => {
      const { rows } = await c.query('insert into users(email,password_hash,name) values($1,$2,$3) on conflict(email) do nothing returning id', [email.toLowerCase(), hash, name]);
      if (rows[0]) await c.query("insert into ratings(user_id,time_control) select $1,unnest(array['bullet','blitz','rapid','classical'])", [rows[0].id]);
      return rows[0]?.id;
    });
    if (!id) return reply.code(409).send({ error: 'Email уже занят' });
    return issue(reply, id);
  });
  app.post('/auth/login', { config: { rateLimit: limited }, schema: body(['email','password'], creds) }, async (req, reply) => {
    const [u] = await q('select id,password_hash from users where email=$1', [req.body.email.toLowerCase()]);
    const ok = u && await argon2.verify(u.password_hash, req.body.password);
    req.log.info({ userId: u?.id, ip: req.ip, ok: !!ok }, 'login');
    if (!ok) return reply.code(401).send({ error: 'Неверный email или пароль' });
    return issue(reply, u.id);
  });
  app.post('/auth/refresh', async (req, reply) => {
    const id = await consume(req.cookies.rt);
    if (!id) return reply.code(401).send({ error: 'Войдите снова' });
    return issue(reply, id);
  });
  app.post('/auth/logout', async (req, reply) => {
    await consume(req.cookies.rt);
    reply.clearCookie('rt', { path: '/api/auth' }).send({ ok: true });
  });

  const auth = { preHandler: requireAuth };
  app.get('/me', auth, async req => req.user);
  app.patch('/me', { ...auth, schema: body([], { name: str(2, 30), avatar: { ...str(0, 500), pattern: '^(https://.*)?$' }, settings: { type: 'object', maxProperties: 20 } }) }, async req => {
    const { name, avatar, settings } = req.body;
    const [u] = await q('update users set name=coalesce($2,name), avatar=coalesce($3,avatar), settings=coalesce($4,settings) where id=$1 returning name,avatar,settings', [req.user.id, name, avatar, settings]);
    return u;
  });
  app.get('/me/stats', auth, async req => {
    const id = [req.user.id];
    const mine = `from games where (white_id=$1 or black_id=$1) and status='finished'`;
    const [ratings, history, games, totals, heatmap] = await Promise.all([
      q('select time_control,rating,rd,games_count from ratings where user_id=$1', id),
      q('select time_control,rating,rd,created_at from rating_history where user_id=$1 order by created_at', id),
      q(`select id,time_control,result,reason,white_id=$1 as is_white,ended_at ${mine} order by ended_at desc limit 50`, id),
      q(`select count(*) filter(where result<>'1/2-1/2' and (result='1-0')=(white_id=$1))::int as wins,
           count(*) filter(where result<>'1/2-1/2' and (result='1-0')<>(white_id=$1))::int as losses,
           count(*) filter(where result='1/2-1/2')::int as draws ${mine}`, id),
      q(`select to_char(ended_at,'YYYY-MM-DD') as day,count(*)::int as n ${mine} group by 1`, id)]);
    return { ratings, history, games, totals: totals[0], heatmap };
  });
  app.get('/me/games/active', auth, async req =>
    q("select id,time_control from games where (white_id=$1 or black_id=$1) and status='active'", [req.user.id]));
  app.get('/admin/users', { preHandler: [requireAuth, requireAdmin] }, async () =>
    q('select id,email,name,role,created_at from users order by created_at desc limit 100'));
}
