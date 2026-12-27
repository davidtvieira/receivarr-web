import { useEffect, useRef, useState } from 'react';
import './ui.css';

// The message at the bottom of the screen (src/app/useToast.js): green for a confirmation, amber for a warning (the app
// worked round a problem), red for an error. Warnings and errors close with a tap.
const ICON = {
  info: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  warn: <><path d="M12 3.5L22 20.5H2z" /><path d="M12 10v4.5M12 17.5v.01" /></>,
  error: <><circle cx="12" cy="12" r="9.5" /><path d="M12 7.5v5.5M12 16.5v.01" /></>,
};

export default function Toast({ message, kind = 'info', onDismiss }) {
  // When the message goes, the last one stays a moment and animates out (the parent keys this by toast, so a new toast is a new instance).
  const last = useRef({ message, kind });
  const [gone, setGone] = useState(!message);
  if (message) last.current = { message, kind };
  useEffect(() => {
    if (message) { setGone(false); return undefined; }
    const t = setTimeout(() => setGone(true), 300);
    return () => clearTimeout(t);
  }, [message]);
  if (gone) return null;
  const leaving = !message;
  const shown = last.current;   // `message` stays as given: the effect above reads it
  const k = ICON[shown.kind] ? shown.kind : 'info', loud = k !== 'info';
  return (
    <div className={'toast toast--' + k + (leaving ? ' toast--out' : '')} role={loud ? 'alert' : 'status'} onClick={loud ? onDismiss : undefined} title={loud ? 'Close' : undefined}>
      <svg className="toast__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">{ICON[k]}</svg>
      <span className="toast__text">{shown.message}</span>
      <button type="button" className="toast__close" aria-label="Close" onClick={(e) => { e.stopPropagation(); onDismiss?.(); }}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  );
}
