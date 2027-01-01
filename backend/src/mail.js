import { randomInt, createHmac } from 'node:crypto';
import { q } from './infra.js';
export const hashCode = (id, code) => createHmac('sha256', process.env.JWT_ACCESS_SECRET).update(`${id}:${code}`).digest('hex');
const newCode = () => String(randomInt(0, 1e6)).padStart(6, '0');

export async function send(to, subject, text) {
  const { RESEND_API_KEY: key, MAIL_FROM: from, NODE_ENV } = process.env;
  if (!key && NODE_ENV !== 'production') { console.log(`Письмо для ${to}: ${text}`); return true; }
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to, subject, text }) }).catch(() => null);
  if (!r?.ok) console.error('resend', r?.status, await r?.text().catch(() => ''));
  return !!r?.ok;
}
// код подтверждения email: не чаще раза в 60 с и не больше 5 в час на аккаунт
export async function sendCode(userId, email) {
  const code = newCode();
  const [ok] = await q(`insert into email_verifications as v(user_id,code_hash,expires_at) values($1,$2,now()+interval '15 minutes')
    on conflict(user_id) do update set code_hash=excluded.code_hash, expires_at=excluded.expires_at, attempts=0, sent_at=now(),
      window_start=case when v.window_start<now()-interval '1 hour' then now() else v.window_start end,
      sent_count=case when v.window_start<now()-interval '1 hour' then 1 else v.sent_count+1 end
    where v.sent_at<now()-interval '60 seconds' and (v.sent_count<5 or v.window_start<now()-interval '1 hour')
    returning 1`, [userId, hashCode(userId, code)]);
  if (!ok) return true; // недавно уже отправляли
  const sent = await send(email, 'Код подтверждения the-Chess', `Ваш код: ${code}\nОн действует 15 минут.`);
  if (!sent) await q("update email_verifications set sent_at=now()-interval '2 minutes' where user_id=$1", [userId]);
  return sent;
}
export async function sendReset(userId, email) {
  const code = newCode();
  await q(`insert into password_resets(user_id,code_hash,expires_at) values($1,$2,now()+interval '20 minutes')
    on conflict(user_id) do update set code_hash=excluded.code_hash, expires_at=excluded.expires_at, attempts=0`, [userId, hashCode(`reset:${userId}`, code)]);
  return send(email, 'Сброс пароля the-Chess', `Код для сброса пароля: ${code}\nОн действует 20 минут. Если вы его не запрашивали, ничего не делайте.`);
}
