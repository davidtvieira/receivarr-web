import { useRef } from 'react';
import { fmt } from '../../lib/format.js';

// A thin scrub bar over the bottom of the picture (it thickens on hover). Dragging moves back in time; letting go jumps there.
// `bar` is what it covers (barSpan); past live there is nothing to watch yet, so the thumb stops there.
export default function SeekBar({ bar, live, thumb, behind, past, dragging, onDrag, onCommit }) {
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
      <span className="seek__time">{programme ? fmt(from) : '−' + span((to - from) / 60000)}</span>
      <input className="range range--seek" type="range" min={from} max={to} step={1000} value={p} style={style}
        aria-label="Go back in time" aria-valuetext={behind > 0 ? `${behind} minutes behind live` : 'Live'}
        onPointerDown={start} onKeyDown={start} onChange={change}
        onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onKeyUp={release} onBlur={release} />
      <span className="seek__time">{past && programme ? fmt(dragging ? p : to) : endLabel(live - thumb, programme && to)}</span>
    </div>
  );
}

// What the right end says: how far behind live the picture is (ms), or, live, when the programme ends (nothing without a guide: LIVE is
// said at the top). A past programme (`past`)
// is not behind live: its end, or where the thumb is.
function endLabel(ms, end) {
  if (ms >= 59500) return '−' + span(ms / 60000);
  if (ms >= 1000) return `−${Math.round(ms / 1000)} s`;
  return end ? fmt(end) : '';
}

// Nothing to go back in: only how far the programme has got.
export function ProgrammeBar({ bar: { from, to }, at, live, past }) {
  const got = Math.min(100, Math.max(0, ((at - from) / (to - from)) * 100));
  return (
    <div className="seek">
      <span className="seek__time">{fmt(from)}</span>
      <div className="seek__still" role="progressbar" aria-label="Programme progress" aria-valuenow={Math.round(got)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: got + '%' }} /></div>
      <span className="seek__time">{past ? fmt(to) : endLabel(live - at, to)}</span>
    </div>
  );
}

// "6 h", "1 h 5 min", "40 min".
function span(minutes) {
  const m = Math.max(1, Math.round(minutes)), rest = m % 60;
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${rest ? ` ${rest} min` : ''}`;
}
