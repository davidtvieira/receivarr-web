import { useEffect, useRef, useState } from 'react';
import { xc } from '../../lib/dispatcharr/session.js';
import { notify, notifyError } from '../../lib/notify.js';

// A recording about to start while every stream of the account is in use (what is being watched, plus the recordings
// already running). Checked from two minutes before its start until three after, while it is still only scheduled.
const LEAD = 2 * 60e3, LATE = 3 * 60e3, FREED = 4e3;

export function useRecordingConflict(cred, recs) {
  const [conflict, setConflict] = useState(null);   // { rec, inUse, max }
  const settled = useRef(new Set());                // let be or cancelled: never asked about again
  const latest = useRef(recs); latest.current = recs;

  const check = useRef(null);
  check.current = async () => {
    const list = latest.current.list || [], now = Date.now();
    const next = list.filter((r) => r.status === 'scheduled' && !settled.current.has(r.id) && r.start - now <= LEAD && now - r.start <= LATE)
      .sort((a, b) => a.start - b.start)[0];
    if (!next) { setConflict(null); return null; }
    try {
      const u = (await xc(cred, '')).user_info, max = +u?.max_connections || 0;
      const inUse = (+u?.active_cons || 0) + latest.current.taken;
      const found = max > 0 && inUse >= max ? { rec: next, inUse, max } : null;
      setConflict(found);
      return found;
    } catch { return null; }   // can't tell now: keep what is shown
  };
  useEffect(() => {
    if (!latest.current.enabled) return undefined;
    const t = setInterval(() => check.current(), 15e3);
    return () => clearInterval(t);
  }, [recs.enabled]);

  const settle = () => { if (conflict) settled.current.add(conflict.rec.id); setConflict(null); };
  return {
    conflict,
    // once the stopped stream's slot is free again
    afterStopping: () => setTimeout(async () => { if (!(await check.current())) notify('Ready to record'); }, FREED),
    retry: async () => {
      const c = await check.current();
      if (c) notifyError(`No free stream (${c.inUse}/${c.max})`); else notify('Ready to record');
    },
    cancel: () => { if (conflict) recs.remove(conflict.rec); settle(); },
    ignore: settle,
  };
}
