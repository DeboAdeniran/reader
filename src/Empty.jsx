export default function Empty({ title, text, action, onAction }) {
  return (
    <div className="emp">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="5" height="16" rx="1" /><rect x="11" y="4" width="5" height="16" rx="1" /><path d="m17.5 6.5 2.5.8-3.4 12.7-2.5-.8" /></svg>
      <h2>{title}</h2>
      <p>{text}</p>
      {action && <button className="add" onClick={onAction}>{action}</button>}
    </div>
  )
}
