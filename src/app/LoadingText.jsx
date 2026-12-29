import { useEffect, useState } from 'react';

const READ_MS = 700;   // each one can be read; the opening itself never waits for it

/** Under the spinner while the app opens, the one place that says what is being loaded: one step fades into the next. */
export default function LoadingText({ text }) {
  const [shown, setShown] = useState({ text, since: Date.now(), before: '' });
  useEffect(() => {
    if (!text || text === shown.text) return undefined;
    const next = setTimeout(() => setShown({ text, since: Date.now(), before: shown.text }), Math.max(0, READ_MS - (Date.now() - shown.since)));
    return () => clearTimeout(next);
  }, [text, shown]);
  return (
    <div className="app__step" role="status">
      {shown.before && <span key={shown.before} className="is-out" aria-hidden="true">{shown.before}</span>}
      <span key={shown.text}>{shown.text}</span>
    </div>
  );
}
