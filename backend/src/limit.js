import { createHash } from 'node:crypto';
import { redis } from './infra.js';
// счётчик с окном в Redis; INCR и EXPIRE выполняются атомарно
const SCRIPT = `local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return { n, redis.call('TTL', KEYS[1]) }`;
const hash = v => createHash('sha256').update(v).digest('hex').slice(0, 32);
const limit = (name, max, seconds, key) => async (req, reply) => {
  const [n, ttl] = await redis.eval(SCRIPT, 1, `rl:${name}:${hash(key(req))}`, seconds);
  if (n <= max) return;
  const wait = Math.max(1, ttl);
  req.log.warn({ limit: name, ip: req.ip }, 'rate limit');
  return reply.code(429).header('retry-after', wait)
    .send({ error: `Слишком много попыток. Повторите через ${wait < 90 ? `${wait} с` : `${Math.ceil(wait / 60)} мин`}.` });
};
export const byIp = (name, max, seconds) => limit(`${name}:ip`, max, seconds, r => r.ip);
export const byEmail = (name, max, seconds) => limit(`${name}:email`, max, seconds, r => r.body.email);
