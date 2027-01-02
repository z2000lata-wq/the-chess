import { useEffect, useState } from 'react';
import Icon from './icons.jsx';

const SIGN = { brilliant: '!!', great: '!', interesting: '!?', best: '★', excellent: '✓', good: '+', inaccuracy: '?!', mistake: '?', blunder: '??' };
const LEGEND = [
  ['brilliant', 'Brilliant', 'Блестящий ход: выигрывающая жертва.'], ['great', 'Great', 'Отличный ход: единственный сильный в позиции.'],
  ['interesting', 'Interesting', 'Жертва с атакой, которую расчёт не может оценить точно.'], ['best', 'Best', 'Лучший из найденных ходов.'], ['excellent', 'Excellent', 'Почти лучший ход.'], ['good', 'Good', 'Нормальный, разумный ход.'],
  ['inaccuracy', 'Inaccuracy', 'Неточность: был ход заметно лучше.'], ['mistake', 'Mistake', 'Ошибка: позиция стала ощутимо хуже.'],
  ['blunder', 'Blunder', 'Зевок: потеря материала или пропущенный мат.'], ['book', 'Book', 'Известный дебютный ход.'],
];
export default function Mark({ mark }) {
  if (!mark) return null;
  return <svg className={`mark ${mark.label}`} viewBox="0 0 22 22" role="img" aria-label={mark.reason}>
    <title>{mark.reason}</title><circle cx="11" cy="11" r="10" />
    {mark.label === 'book' ? <path d="M5 6h4l2 2 2-2h4v9h-4l-2 1.5L9 15H5zM11 8v8" /> : <text x="11" y="15">{SIGN[mark.label]}</text>}
  </svg>;
}
export function Legend() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = e => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  return <>
    <button className="square legend-open" aria-label="Расшифровка значков" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="help" /></button>
    {open && <div className="overlay" onClick={e => e.target === e.currentTarget && setOpen(false)}>
      <div className="card modal info" role="dialog" aria-modal="true" aria-label="Значки ходов">
        <div className="row"><h3 className="grow">Значки ходов</h3><button className="square" autoFocus aria-label="Закрыть" onClick={() => setOpen(false)}><Icon name="close" /></button></div>
        <ul className="legend">{LEGEND.map(([label, title, text]) => <li key={label}><Mark mark={{ label, reason: title }} /><span><b>{title}</b><small>{text}</small></span></li>)}</ul>
      </div></div>}
  </>;
}
