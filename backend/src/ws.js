import { WebSocketServer } from 'ws';
import { verifyAccess } from './auth.js';
import { act, clients } from './game/service.js';
import { join, leave } from './game/matchmaker.js';

export function attachWs(server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048, verifyClient: ({ origin }) => origin === process.env.FRONTEND_ORIGIN });
  wss.on('connection', ws => {
    let userId, count = 0;
    const reset = setInterval(() => count = 0, 1000);
    const deadline = setTimeout(() => ws.close(4001), 5000);
    ws.on('error', () => {});
    ws.on('message', async raw => {
      try {
        if (++count > 10) return ws.close(4029);
        const msg = JSON.parse(raw);
        if (!userId) { // первое сообщение: токен (не в URL, чтобы не попал в логи)
          userId = verifyAccess(msg.token); clearTimeout(deadline);
          if (!clients.has(userId)) clients.set(userId, new Set());
          clients.get(userId).add(ws);
          return ws.send('{"type":"ready"}');
        }
        if (msg.type === 'queue') await join(userId, msg.tc);
        else if (msg.type === 'cancel') await leave(userId);
        else if (['join', 'move', 'resign', 'offer_draw', 'draw_accept', 'draw_decline'].includes(msg.type)) await act(userId, msg);
      } catch (e) {
        if (!userId) return ws.close(4001);
        ws.send(JSON.stringify({ type: 'error', error: e.message.startsWith('Invalid move') ? 'Нелегальный ход' : 'Действие не выполнено' }));
      }
    });
    ws.on('close', () => {
      clearInterval(reset); clearTimeout(deadline);
      const set = clients.get(userId);
      set?.delete(ws);
      if (set && !set.size) { clients.delete(userId); leave(userId).catch(console.error); }
    });
  });
}
