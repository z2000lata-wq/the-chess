const SIGN = { brilliant: '!!', great: '!', best: '★', excellent: '✓', good: '+', inaccuracy: '?!', mistake: '?', blunder: '??' };
export default function Mark({ mark }) {
  if (!mark) return null;
  return <svg className={`mark ${mark.label}`} viewBox="0 0 20 20" role="img" aria-label={mark.reason}>
    <title>{mark.reason}</title><circle cx="10" cy="10" r="10" />
    {mark.label === 'book' ? <path d="M4 5h4l2 2 2-2h4v9h-4l-2 1.5L8 14H4zM10 7v8" /> : <text x="10" y="14">{SIGN[mark.label]}</text>}
  </svg>;
}
