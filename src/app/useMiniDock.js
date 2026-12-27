import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'miniDock', MIN_W = 280, MAX_W = 560, EDGE = 16;
const CORNERS = ['tl', 'tr', 'bl', 'br'];
const load = () => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (!d) return null;
    return { c: CORNERS.includes(d.c) ? d.c : 'br', w: d.w || 0 };   // older saves ({ r, b, w }): bottom-right
  } catch { return null; }
};

// What the mini player must stay clear of: the nav rail on the left (a tab bar at the bottom on phones) and the top bar.
function insets() {
  const nav = document.querySelector('.nav')?.getBoundingClientRect();
  const top = document.querySelector('.topbar')?.getBoundingClientRect();
  const vh = window.innerHeight;
  const side = nav && nav.height > vh * 0.5;   // a rail down the left; otherwise a tab bar along the bottom
  return { l: side ? nav.right : 0, t: top ? top.bottom : 0, b: !side && nav ? vh - nav.top : 0 };
}

/**
 * The mini player while browsing: always in one of the four corners. Dragged by its top bar, it follows the pointer and,
 * let go, slides to the nearest corner; resized from its top-left handle. The corner and width are saved for next time.
 * Returns { style, onDragStart, onResizeStart, dragged } (dragged(): the last press moved it, so it was not a click).
 */
export function useMiniDock(on) {
  const [dock, setDock] = useState(load);   // { c: corner, w } or null = the CSS default (bottom-right)
  const [drag, setDrag] = useState(null);   // { r, b } while it is being dragged
  const [, relayout] = useState(0);
  const moved = useRef(false), box = useRef(null);
  useEffect(() => { if (dock) localStorage.setItem(KEY, JSON.stringify(dock)); }, [dock]);

  const width = useCallback((w) => Math.min(Math.max(w, MIN_W), MAX_W, window.innerWidth - 2 * EDGE), []);
  // right / bottom for a corner, from the box size and what it must stay clear of
  const place = useCallback((c, w) => {
    const vw = window.innerWidth, vh = window.innerHeight, h = box.current?.offsetHeight || w * 0.66, i = insets();
    return { r: c[1] === 'r' ? EDGE : Math.max(EDGE, vw - w - i.l - EDGE), b: c[0] === 'b' ? i.b + EDGE : Math.max(EDGE, vh - h - i.t - EDGE) };
  }, []);

  const track = (e, kind) => {
    const el = e.currentTarget.closest('.watch');
    if (!el || e.button > 0) return;
    box.current = el;
    const rect = el.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY, r: window.innerWidth - rect.right, b: window.innerHeight - rect.bottom, w: rect.width };
    const corner = dock?.c || 'br';
    moved.current = false;
    let last = null;
    const move = (ev) => {
      const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
      if (!moved.current && Math.abs(dx) + Math.abs(dy) < 5) return;   // a click, not a drag yet
      moved.current = true; ev.preventDefault();
      if (kind === 'resize') { setDock({ c: corner, w: width(start.w - dx) }); return; }
      last = { r: start.r - dx, b: start.b - dy };
      setDrag(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-dragging');
      if (kind === 'move' && last) {   // to the corner nearest the middle of the box
        const cx = window.innerWidth - last.r - start.w / 2, cy = window.innerHeight - last.b - rect.height / 2;
        setDock({ c: (cy < window.innerHeight / 2 ? 't' : 'b') + (cx < window.innerWidth / 2 ? 'l' : 'r'), w: width(start.w) });
      }
      setDrag(null);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    document.body.classList.add('is-dragging');
  };
  const onDragStart = (e) => { if (!e.target.closest('button')) track(e, 'move'); };
  const onResizeStart = (e) => { e.stopPropagation(); track(e, 'resize'); };

  useEffect(() => {   // the window changed size: place it again in its corner
    if (!on) return undefined;
    const fit = () => relayout((n) => n + 1);
    window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit);
  }, [on]);

  if (!on || (!dock && !drag)) return { style: undefined, onDragStart, onResizeStart, dragged: () => moved.current };
  const w = width(dock?.w || box.current?.offsetWidth || 360);
  const p = drag || place(dock?.c || 'br', w);
  const style = { right: p.r, bottom: p.b, width: w, transition: drag ? 'none' : 'right var(--motion), bottom var(--motion)' };
  return { style, onDragStart, onResizeStart, dragged: () => moved.current };
}
