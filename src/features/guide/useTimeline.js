import { useLayoutEffect, useRef, useState } from 'react';
import { config } from '../../lib/config.js';
import { CHAN_W, CHAN_W_NARROW, NARROW_W, SLOT_MIN, VIEW_MIN, VIEW_MIN_NARROW } from './constants.js';

/**
 * Horizontal timeline for the guide: geometry (minutes → pixels), scroll tracking, drag-to-pan,
 * and the imperative moves. It always opens scrolled to "now" (until the user scrolls themselves).
 */
export function useTimeline(now) {
  const wrap = useRef(null);
  const [view, setView] = useState({ w: 0, left: 0 });   // w stays 0 until the real width is measured
  const touched = useRef(false);                          // the user has scrolled on their own
  const leftTime = useRef(null);                          // time at the left edge, kept across resizes

  const start = useRef(null);
  if (start.current === null) {   // fixed for the session so scrolling never jumps
    const b = new Date(now); b.setMinutes(Math.floor(b.getMinutes() / SLOT_MIN) * SLOT_MIN, 0, 0);
    start.current = +b - config.guide.pastHours * 3600e3;
  }
  const end = start.current + (config.guide.pastHours + config.guide.futureHours) * 3600e3;
  const narrow = !!view.w && view.w < NARROW_W;
  const chanW = narrow ? CHAN_W_NARROW : CHAN_W;
  const px = Math.max(3, ((view.w || 1000) - chanW - 2) / (narrow ? VIEW_MIN_NARROW : VIEW_MIN));   // fit 3 hours on screen (1.5 on a phone)
  const x = (t) => (t - start.current) / 60000 * px;
  const nowLeft = () => Math.max(0, x(Date.now()) - 30 * px);            // "now" 30 minutes from the left edge

  useLayoutEffect(() => {
    const el = wrap.current;
    const measure = () => setView((v) => ({ ...v, w: el.clientWidth }));
    const ro = new ResizeObserver(measure); ro.observe(el); measure();
    return () => ro.disconnect();
  }, []);

  // Placement: on now until the user scrolls; afterwards keep the same left-edge time through resizes.
  useLayoutEffect(() => {
    if (!view.w) return;
    const el = wrap.current;
    if (!touched.current || leftTime.current == null) el.scrollLeft = nowLeft();
    else el.scrollLeft = x(leftTime.current);
  }, [px, view.w]);   // eslint-disable-line react-hooks/exhaustive-deps

  const raf = useRef(0);
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const l = wrap.current.scrollLeft;
      leftTime.current = start.current + l / px * 60000;
      setView((v) => ({ ...v, left: l }));
    });
  };

  // Mouse drag to pan (touch and trackpads already scroll natively).
  const drag = useRef(null), suppressClick = useRef(false);
  const onPointerDown = (e) => {
    touched.current = true;
    if (e.pointerType === 'mouse' && e.button === 0) drag.current = { x: e.clientX, y: e.clientY, l: wrap.current.scrollLeft, t: wrap.current.scrollTop, moved: false };
  };
  const onPointerMove = (e) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > 6) { d.moved = true; wrap.current.classList.add('is-panning'); }
    if (d.moved) { wrap.current.scrollLeft = d.l - dx; wrap.current.scrollTop = d.t - dy; }
  };
  const onPointerUp = () => {
    if (drag.current?.moved) { suppressClick.current = true; setTimeout(() => { suppressClick.current = false; }, 0); }
    drag.current = null; wrap.current.classList.remove('is-panning');
  };
  const onClickCapture = (e) => { if (suppressClick.current) { e.stopPropagation(); e.preventDefault(); } };

  const api = {
    by: (minutes) => { touched.current = true; wrap.current.scrollBy({ left: minutes * px, behavior: 'smooth' }); },
    // Bring a channel's row into view (centred) if it isn't fully visible already.
    toChannel: (id) => {
      const el = wrap.current, row = el.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (!row) return;
      const headH = 34, top = row.offsetTop, bottom = top + row.offsetHeight;
      if (top >= el.scrollTop + headH && bottom <= el.scrollTop + el.clientHeight) return;
      el.scrollTo({ top: Math.max(0, top - (el.clientHeight - row.offsetHeight) / 2), behavior: 'smooth' });
    },
    // A search result: its channel's row into view, and its start time 30 minutes from the left edge.
    toProgramme: (id, s) => {
      touched.current = true;
      api.toChannel(id);
      wrap.current.scrollTo({ left: Math.max(0, x(s) - 30 * px), behavior: 'smooth' });
    },
    toNow: () => { touched.current = false; wrap.current.scrollTo({ left: nowLeft(), behavior: 'smooth' }); },
  };

  return {
    wrap, view, px, x, api, start: start.current, end, chanW, narrow,
    width: x(end),
    handlers: { onScroll, onWheel: () => { touched.current = true; }, onTouchStart: () => { touched.current = true; }, onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onPointerLeave: onPointerUp, onClickCapture },
  };
}
