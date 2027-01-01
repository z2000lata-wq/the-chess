import argon2 from 'argon2';
import { q, tx } from '../infra.js';
import { send, sendCode, sendReset, hashCode } from '../mail.js';
import { byIp, byEmail } from '../limit.js';
import { issue, consume, requireAuth, requireAdmin } from '../auth.js';

const str = (min, max) => ({ type: 'string', minLength: min, maxLength: max });
const body = (required, properties) => ({ body: { type: 'object', required, additionalProperties: false, properties } });
const creds = { email: { ...str(3, 254), format: 'email' }, password: str(8, 128) };

export default async function api(app) {
  // email приводим к одному виду до проверки схемы и лимитов
  app.addHook('preValidation', async req => {
    if (typeof req.body?.email === 'string') req.body.email = req.body.email.trim().toLowerCase();
  });
  const guard = (...preHandler) => ({ preHandler });
  const code6 = { type: 'string', pattern: '^[0-9]{6}$' };
  const noMail = reply => reply.code(502).send({ error: 'Не удалось отправить письмо. Попробуйте позже.' });

  app.post('/auth/register', { ...guard(byIp('register', 10, 3600), byEmail('register', 1, 60), byEmail('register-h', 5, 3600)),
    schema: body(['email','password','name'], { ...creds, name: str(2, 30) }) }, async (req, reply) => {
    const { email, password, name } = req.body;
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const id = await tx(async c => {
      const { rows } = await c.query('insert into users as u(email,password_hash,name) values($1,$2,$3) on conflict(email) do update set password_hash=excluded.password_hash, name=excluded.name where not u.email_verified returning id', [email, hash, name]);
      if (rows[0]) await c.query("insert into ratings(user_id,time_control) select $1,unnest(array['bullet','blitz','rapid','classical']) on conflict do nothing", [rows[0].id]);
      return rows[0]?.id;
    });
    // ответ одинаков для нового и занятого email
    const sent = id ? await sendCode(id, email)
      : await send(email, 'Аккаунт the-Chess уже есть', 'Кто-то пытался зарегистрироваться с вашим email. Аккаунт уже существует: войдите или нажмите «Забыли пароль?».');
    return sent ? { pending: true } : noMail(reply);
  });
  // пароль обязателен: чужая регистрация на ваш email не даст чужому паролю пройти подтверждение
  app.post('/auth/verify-email', { ...guard(byIp('verify', 30, 600), byEmail('verify', 10, 600)),
    schema: body(['email','password','code'], { ...creds, code: code6 }) }, async (req, reply) => {
    const { email, password, code } = req.body;
    const [u] = await q('select id,password_hash from users where email=$1 and not email_verified', [email]);
    if (!u || !await argon2.verify(u.password_hash, password)) return reply.code(400).send({ error: 'Неверные данные. Начните вход заново.' });
    const [v] = await q('update email_verifications set attempts=attempts+1 where user_id=$1 and attempts<5 and expires_at>now() returning code_hash', [u.id]);
    if (!v) return reply.code(400).send({ error: 'Срок кода истёк или попытки кончились. Запросите новый.' });
    if (v.code_hash !== hashCode(u.id, code)) return reply.code(400).send({ error: 'Неверный код' });
    await q('update users set email_verified=true where id=$1', [u.id]);
    await q('delete from email_verifications where user_id=$1', [u.id]);
    return issue(reply, u.id);
  });
  const mailLimits = name => guard(byIp(name, 20, 3600), byEmail(name, 1, 60), byEmail(`${name}-h`, 5, 3600));
  const onlyEmail = body(['email'], { email: creds.email });
  // письмо уходит в фоне: по ответу и его времени нельзя узнать, есть ли аккаунт
  app.post('/auth/resend-code', { ...mailLimits('resend'), schema: onlyEmail }, async req => {
    q('select id from users where email=$1 and not email_verified', [req.body.email])
      .then(([u]) => u && sendCode(u.id, req.body.email)).catch(e => req.log.error(e.message));
    return { ok: true };
  });
  app.post('/auth/forgot-password', { ...mailLimits('forgot'), schema: onlyEmail }, async req => {
    q('select id from users where email=$1', [req.body.email])
      .then(([u]) => u && sendReset(u.id, req.body.email)).catch(e => req.log.error(e.message));
    return { message: 'Если аккаунт существует, письмо отправлено' };
  });
  app.post('/auth/reset-password', { ...guard(byIp('reset', 30, 900), byEmail('reset', 10, 900)),
    schema: body(['email','password','code'], { ...creds, code: code6 }) }, async (req, reply) => {
    const { email, password, code } = req.body;
    const bad = () => reply.code(400).send({ error: 'Неверный или истёкший код. Можно запросить новый.' });
    const [v] = await q(`update password_resets r set attempts=attempts+1 from users u
      where u.id=r.user_id and u.email=$1 and r.attempts<5 and r.expires_at>now() returning r.user_id, r.code_hash`, [email]);
    if (!v || v.code_hash !== hashCode(`reset:${v.user_id}`, code)) return bad();
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const done = await tx(async c => {
      const used = await c.query('delete from password_resets where user_id=$1 and code_hash=$2 returning 1', [v.user_id, v.code_hash]);
      if (!used.rowCount) return false; // код уже использован
      await c.query("update users set password_hash=$2, email_verified=true, password_changed_at=date_trunc('second',now()) where id=$1", [v.user_id, hash]);
      await c.query('delete from email_verifications where user_id=$1', [v.user_id]);
      return true;
    });
    if (!done) return bad();
    send(email, 'Пароль the-Chess изменён', 'Пароль вашего аккаунта изменён. Если это были не вы, сразу сбросьте его ещё раз.').catch(() => {});
    return { ok: true };
  });
  app.post('/auth/login', { ...guard(byIp('login', 10, 60), byEmail('login', 5, 60)), schema: body(['email','password'], creds) }, async (req, reply) => {
    const [u] = await q('select id,password_hash,email_verified from users where email=$1', [req.body.email]);
    const ok = u && await argon2.verify(u.password_hash, req.body.password);
    req.log.info({ userId: u?.id, ip: req.ip, ok: !!ok }, 'login');
    if (!ok) return reply.code(401).send({ error: 'Неверный email или пароль' });
    if (!u.email_verified) return reply.code(403).send({ error: 'Подтвердите email' });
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
