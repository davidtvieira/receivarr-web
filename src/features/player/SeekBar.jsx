import { useRef } from 'react';
import { fmt } from '../../lib/format.js';

// A thin scrub bar over the bottom of the picture (it thickens on hover). Dragging moves back in time; letting go jumps there.
// `bar` is what it covers (barSpan); past live there is nothing to watch yet, so the thumb stops there.
export default function SeekBar({ bar, live, thumb, behind, onDrag, onCommit }) {
  // The press under way: the value it has reached. Kept here, not in state, so letting go acts on
  // what the slider really showed, and a change outside a press is applied at once instead of leaving the thumb held.
  const press = useRef(null);
  const { from, to, low, programme } = bar;
  const inside = (t) => Math.max(low, Math.min(t, live, to));
  const share = (t) => (to > from ? Math.min(1, Math.max(0, (t - from) / (to - from))) * 100 : 100) + '%';
  const p = inside(thumb);
  const style = { '--fill': share(p), '--live': share(live) };
  const change = (e) => {
    const t = inside(+e.target.value);
    if (!press.current) { onCommit(t); return; }
    press.current.value = t;
    onDrag(t);
  };
  const start = () => { press.current ||= { value: null }; };
  const release = () => {
    const value = press.current?.value;
    press.current = null;
    if (value != null) onCommit(value);
  };
  return (
    <div className="seek">
      {programme && <span className="seek__time">{fmt(from)}</span>}
      <input className="range range--seek" type="range" min={from} max={to} step={1000} value={p} style={style}
        aria-label="Go back in time" aria-valuetext={behind > 0 ? `${behind} minutes behind live` : 'Live'}
        onPointerDown={start} onKeyDown={start} onChange={change}
        onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onKeyUp={release} onBlur={release} />
      {programme && <span className="seek__time">{fmt(to)}</span>}
    </div>
  );
}

// What the time pill says: LIVE, or the clock time and how far behind (lag: the same in seconds).
export function seekLabel(behind, pos, fmt, lag = 0) {
  if (lag >= 1 && lag < 60) return `${fmt(pos)} · −${Math.round(lag)} s`;
  if (behind <= 0) return 'LIVE';
  const off = behind >= 60 ? `${Math.floor(behind / 60)} h ${behind % 60} min` : `${behind} min`;
  return `${fmt(pos)} · −${off}`;
}
