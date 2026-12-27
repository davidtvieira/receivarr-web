import { useEffect, useRef, useState } from 'react';

// The info and controls drawn over the picture show on hover, while paused, and for a few seconds after a tap.
// `key` changes when another channel starts, which puts them away: only the loading shows then.
export function useOverlay(key) {
  const [peek, setPeek] = useState(false);      // shown for a moment (after a tap)
  const [hover, setHover] = useState(false);    // a mouse is over the player (never set by touch: CSS :hover sticks after a tap)
  const timer = useRef(null), idle = useRef(null);
  const show = () => { setPeek(true); clearTimeout(timer.current); timer.current = setTimeout(() => setPeek(false), 4000); };
  const hide = () => { clearTimeout(timer.current); setPeek(false); };
  useEffect(() => { hide(); return () => { clearTimeout(timer.current); clearTimeout(idle.current); }; }, [key]);   // eslint-disable-line react-hooks/exhaustive-deps

  const handlers = {
    // Touch: a tap on the picture toggles the overlay (tap again to hide it); taps on the controls themselves just keep it up.
    onPointerDown: (e) => {
      if (e.pointerType === 'touch' && peek && !e.target.closest('.controls, .pinfo, .player__center')) return hide();
      show();
    },
    // Mouse: shown while it moves; hidden (cursor too) 2.5 s after it stops, unless it rests on the controls.
    onPointerMove: (e) => {
      if (e.pointerType !== 'mouse') return;
      if (!hover) setHover(true);
      clearTimeout(idle.current);
      if (!e.target.closest('.controls, .trackmenu, button, input')) idle.current = setTimeout(() => setHover(false), 2500);
    },
    onPointerLeave: (e) => { clearTimeout(idle.current); setHover(false); if (e.pointerType === 'mouse') hide(); },
  };
  return { peek, hover, handlers };
}
