import { classifyMove } from './classify.js';
// один результат на ход (без «мигания»), кэш по (FEN до, ход); новые ходы идут первыми
const cache = new Map(), queue = [];
let running = false;
function pump() {
  const job = queue.pop();
  if (!job) { running = false; return; }
  const id = `${job.before}|${job.san}`;
  if (!cache.has(id)) {
    try { cache.set(id, classifyMove(job.before, job.san, job.after, job.history)); }
    catch (e) { console.error(e); cache.set(id, null); }
  }
  postMessage({ key: job.key, result: cache.get(id) });
  setTimeout(pump);
}
onmessage = ({ data }) => {
  queue.push(data);
  if (!running) { running = true; setTimeout(pump); }
};
