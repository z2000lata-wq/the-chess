import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import api from './routes/api.js';
import { attachWs } from './ws.js';
import { restoreTimers } from './game/service.js';
import { clearQueues } from './game/matchmaker.js';

const app = Fastify({ logger: true, trustProxy: true, bodyLimit: 16384 });
app.setErrorHandler((err, req, reply) => {
  const code = err.statusCode ?? 500;
  if (code >= 500) req.log.error(err);
  reply.code(code).send({ error: code >= 500 ? 'Ошибка сервера' : code === 429 ? 'Слишком часто. Подождите минуту.' : err.message });
});
app.addHook('onResponse', async (req, reply) => {
  if ([403, 429].includes(reply.statusCode)) req.log.warn({ ip: req.ip, url: req.url, status: reply.statusCode }, 'security');
});
await app.register(helmet);
await app.register(cookie);
await app.register(rateLimit, { max: 100, timeWindow: '1 minute' });
app.get('/health', async () => ({ ok: true }));
await app.register(api, { prefix: '/api' });
attachWs(app.server);
await clearQueues();
await restoreTimers();
await app.listen({ port: Number(process.env.PORT) || 3000, host: '0.0.0.0' });
