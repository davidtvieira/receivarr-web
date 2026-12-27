import { useEffect, useState } from 'react';
import { lastLockError, lockTo, orientationLockable, unlock } from '../../../lib/orientation.js';
import { notifyError, notifyWarn } from '../../../lib/notify.js';

// Fullscreen for the element in `boxRef`. On a phone it also turns the screen to landscape (where the browser allows it:
// Android Chrome; see lib/orientation.js); leaving fullscreen unlocks the orientation again.
export function useFullscreen(boxRef) {
  useEffect(() => {
    const onChange = () => { if (!document.fullscreenElement) unlock(); };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  return async () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    try { await boxRef.current.requestFullscreen(); } catch (e) { console.warn('fullscreen', e); notifyError('Fullscreen didn’t start'); return undefined; }
    if (!(await lockTo('landscape')) && orientationLockable() && matchMedia('(pointer: coarse)').matches) {
      { console.warn('landscape', lastLockError()); notifyWarn('Use the rotate button'); }
    }
    return undefined;
  };
}

/** Whether the element in `boxRef` is fullscreen right now (the rotate button shows only then). */
export function useIsFullscreen(boxRef) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const onChange = () => setOn(!!boxRef.current && document.fullscreenElement === boxRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [boxRef]);
  return on;
}
