import { useEffect, useRef, useState } from 'react';
import { lockTo, unlock } from '../../../lib/orientation.js';
import { notifyError } from '../../../lib/notify.js';

/**
 * Fullscreen for the whole grid. In it, the bar and tile names show on movement or a tap and fade after a few seconds, and the
 * left / right arrows move the sound between tiles (up / down still change the channel).
 */
export function useGridFullscreen({ rootRef, active, focus, count, onFocus }) {
  const [fs, setFs] = useState(false), [ui, setUi] = useState(true);
  const timer = useRef(null);
  const showUi = () => { setUi(true); clearTimeout(timer.current); timer.current = setTimeout(() => setUi(false), 3000); };

  useEffect(() => {
    const onChange = () => {
      const on = document.fullscreenElement === rootRef.current;
      setFs(on); showUi();
      if (!on) unlock();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => { document.removeEventListener('fullscreenchange', onChange); clearTimeout(timer.current); if (document.fullscreenElement === rootRef.current) document.exitFullscreen?.(); };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!fs || !active) return undefined;
    const onKey = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      onFocus((focus + (e.key === 'ArrowRight' ? 1 : count - 1)) % count); showUi();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fs, focus, count]);   // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    try { await rootRef.current.requestFullscreen(); } catch (e) { console.warn('fullscreen', e); notifyError('Fullscreen didn’t start'); return undefined; }
    await lockTo('landscape');
    return undefined;
  };
  return { fs, ui, showUi, toggle };
}
