import { useEffect } from 'react';

// Keeps the screen awake while `active` (needs a secure page, so it does nothing over plain http).
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return undefined;
    let lock = null, dead = false;
    const take = () => navigator.wakeLock.request('screen').then((l) => { if (dead) l.release().catch(() => {}); else lock = l; }).catch(() => {});
    take();
    const onVis = () => { if (document.visibilityState === 'visible' && (!lock || lock.released)) take(); };   // the lock is dropped when the tab is hidden
    document.addEventListener('visibilitychange', onVis);
    return () => { dead = true; document.removeEventListener('visibilitychange', onVis); lock?.release().catch(() => {}); };
  }, [active]);
}
