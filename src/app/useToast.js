import { useCallback, useEffect, useRef, useState } from 'react';
import { TOAST_EVENT } from '../lib/notify.js';

// Short messages at the bottom of the screen: `say('text', ms, kind)`; kind 'info' (confirmations) or 'error' (red, tap to
// close). Also shows what lib/notify.js sends from anywhere in the app. An error is never cut short: what arrives while it
// shows waits for it (errors first, then the latest confirmation). The same text again just restarts its timer.
export function useToast() {
  const [cur, setCur] = useState(null);   // { text, kind, ms, n }; n is new each time one is shown, so the same text plays its entrance again
  const st = useRef({ cur: null, queue: [], timer: null });

  const show = useCallback(function next(t) {
    const s = st.current;
    clearTimeout(s.timer);
    s.cur = t ? { ...t, n: (s.n = (s.n || 0) + 1) } : null;
    setCur(s.cur);
    if (t) s.timer = setTimeout(() => next(s.queue.shift()), t.ms);
  }, []);

  const say = useCallback((text, ms = 2500, kind = 'info') => {
    const s = st.current, t = { text, kind, ms };
    if (s.cur?.text === text) return show(t);
    if (s.cur?.kind === 'error') {
      const errors = s.queue.filter((q) => q.kind === 'error'), info = s.queue.filter((q) => q.kind !== 'error');
      s.queue = kind === 'error' ? [...errors, t, ...info].slice(0, 4) : [...errors, t];
      return undefined;
    }
    return show(t);
  }, [show]);

  const dismiss = useCallback(() => show(st.current.queue.shift()), [show]);

  useEffect(() => {
    const on = (e) => say(e.detail.text, e.detail.ms, e.detail.kind);
    addEventListener(TOAST_EVENT, on);
    return () => { removeEventListener(TOAST_EVENT, on); clearTimeout(st.current.timer); };   // eslint-disable-line react-hooks/exhaustive-deps
  }, [say]);

  return { message: cur?.text || '', kind: cur?.kind || 'info', n: cur?.n ?? st.current.n ?? 0, say, dismiss };
}
