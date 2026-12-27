import { useEffect, useRef } from 'react';
import ProgCard from '../../components/cards/ProgCard.jsx';
import { config } from '../../lib/config.js';
import './UpNext.css';

// Under About on the player page: the channel's schedule in one scrolling row, in time order: earlier programmes on the
// left, the one on now in the middle (highlighted, scrolled into view), the ones to come on the right; the others are
// dimmed. Clicking one opens its details as in the TV Guide: Watch (catch-up, when archived) for an earlier one, Record
// for one to come.
export default function UpNext({ channel, progs, now, onInfo }) {
  const days = channel?.archiveDays || 0;
  const canReplay = (p) => !!(config.catchup && p.e <= now && p.archive && days > 0);
  const at = progs.findIndex((p) => p.e > now);   // the one on now (or the next, between programmes)
  const list = at < 0 ? progs.slice(-6) : progs.slice(Math.max(0, at - 6), at + 9);
  const strip = useRef(null), cur = useRef(null);
  const curS = at >= 0 ? progs[at].s : null;
  // Bring the current programme to the middle when the channel (or the programme on now) changes.
  useEffect(() => {
    const s = strip.current, c = cur.current;
    if (s && c) s.scrollLeft = c.offsetLeft - s.offsetLeft - (s.clientWidth - c.offsetWidth) / 2;
  }, [channel?.id, curS]);
  // Drag with the mouse to scroll the row (touch already swipes); a drag does not count as a click on the card under it.
  const drag = useRef(null);
  const onPointerDown = (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag.current = { x: e.clientX, left: strip.current.scrollLeft, moved: false };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 5) { d.moved = true; strip.current.classList.add('is-dragging'); strip.current.setPointerCapture?.(e.pointerId); }
    if (d.moved) strip.current.scrollLeft = d.left - dx;
  };
  const onPointerUp = () => {
    const d = drag.current; drag.current = null;
    strip.current?.classList.remove('is-dragging');
    if (d?.moved) strip.current.addEventListener('click', (ev) => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
  };
  return (
    <section className="upnext">
      <span className="label">Schedule{channel ? ` · ${channel.name}` : ''}</span>
      {list.length && channel ? (
        <div className="upnext__strip" ref={strip} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          onDragStart={(e) => e.preventDefault()}>
          {list.map((p) => {
            const isNow = p.s <= now && now < p.e;
            return (
              <div key={p.s} ref={p.s === curS ? cur : null} className={'upnext__item' + (isNow ? ' is-now' : p.e <= now ? ' is-past' : ' is-next')}>
                <ProgCard wide badge={false} channel={channel} prog={p} now={now} onClick={() => onInfo?.(channel, p, canReplay(p))} />
              </div>
            );
          })}
        </div>
      ) : <p className="muted">No programmes.</p>}
    </section>
  );
}
