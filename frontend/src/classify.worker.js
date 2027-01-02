import { classifyMove } from './classify.js';
// сначала быстрая оценка всех новых ходов, потом уточнение глубже
const fast = [], deep = [];
let running = false;
function pump() {
  const quick = fast.length > 0, job = quick ? fast.shift() : deep.shift();
  if (!job) { running = false; return; }
  const result = classifyMove(job.before, job.san, job.after, job.history, quick ? 1 : 2);
  postMessage({ key: job.key, result });
  if (quick && result.label !== 'book') deep.push(job);
  setTimeout(pump); // даём принять новые ходы
}
onmessage = ({ data }) => {
  fast.push(data);
  if (!running) { running = true; setTimeout(pump); }
};
