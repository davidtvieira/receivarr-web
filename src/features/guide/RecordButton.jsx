import { useState } from 'react';
import Button, { CancelButton } from '../../components/ui/Button.jsx';
import { Close, RecordIcon, StopIcon } from '../../components/ui/Icons.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { fmt } from '../../lib/format.js';
import './ProgrammeModal.css';

// "Record from a specific time": a small dialog over the programme's; a clock time (typed or with the slider) between
// `first` (the programme's start, or now when it is on) and a minute before its end.
function RecordFrom({ prog, first, onRecord, onClose }) {
  const start = Math.ceil(first / 60000) * 60000, last = prog.e - 60000;
  const [at, setAt] = useState(start);
  const hhmm = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const fromInput = (v) => {   // "14:00" -> that time on the programme's day(s), kept inside the allowed range
    const [h, m] = v.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return;
    for (const base of [start, last]) { const d = new Date(base); d.setHours(h, m, 0, 0); if (+d >= start && +d <= last) { setAt(+d); return; } }
  };
  const mins = Math.max(0, Math.round((last - start) / 60000)), off = Math.round((at - start) / 60000);
  return (
    <Modal title="Record from a specific time" onClose={onClose}>
      <div className="rf">
        <p className="rf__what"><b>{prog.title}</b> · {fmt(prog.s)} – {fmt(prog.e)}</p>
        <label className="rf__time">
          <span>Start recording at</span>
          <input type="time" value={hhmm(at)} min={hhmm(start)} max={hhmm(last)} onChange={(e) => fromInput(e.target.value)} />
        </label>
        <input className="rf__range" type="range" min="0" max={mins} step="1" value={off} aria-label="Start time" onChange={(e) => setAt(start + +e.target.value * 60000)} />
        <div className="rf__ends"><span>{fmt(start)}</span><span>{fmt(prog.e)}</span></div>
        <p className="rf__sum">{`Records ${fmt(at)} – ${fmt(prog.e)} (${Math.round((prog.e - at) / 60000)} min)`}</p>
        <div className="rf__foot">
          <CancelButton onClick={onClose} />
          <Button onClick={() => onRecord(at)} icon={<RecordIcon size={14} />}>Record</Button>
        </div>
      </div>
    </Modal>
  );
}

// A programme's Record button, on its details: a small menu (from now / this programme, from a chosen time, every
// episode), or Stop / Cancel once it is set. rec: { rec, onRecord(from?), onSeries, onCancel }.
export default function RecordButton({ prog, now, rec }) {
  const live = prog.s <= now && now < prog.e, soon = prog.s > now;
  const [recMenu, setRecMenu] = useState(false), [recPick, setRecPick] = useState(false);
  // "From a specific time": the minutes still to come (from now when live), in whole minutes.
  const recFirst = live ? Math.ceil((now - prog.s) / 60000) : 0;
  const button = (!rec.rec
    ? (
      <span className="pm__menuwrap">
        <Button aria-haspopup="menu" aria-expanded={recMenu} onClick={() => setRecMenu(!recMenu)} icon={<RecordIcon size={14} />}>{soon ? "Schedule recording" : "Record"}</Button>
        {recMenu && (
          <>
            <span className="pm__menuback" onClick={() => setRecMenu(false)} />
            <span className="pm__menu" role="menu">
              <button type="button" role="menuitem" onClick={() => { setRecMenu(false); rec.onRecord(); }}>{live ? 'From now' : 'This programme'}</button>
              <button type="button" role="menuitem" onClick={() => { setRecMenu(false); setRecPick(true); }}>From a specific time…</button>
              {prog.title && rec.onSeries && <button type="button" role="menuitem" onClick={() => { setRecMenu(false); rec.onSeries(); }}>Every episode</button>}
            </span>
          </>
        )}
      </span>
    )
    : <Button variant="danger" onClick={rec.onCancel} icon={rec.rec.status === 'recording' ? <StopIcon size={14} /> : <Close size={16} />}>{rec.rec.status === 'recording' ? 'Stop recording' : 'Cancel recording'}</Button>);
  return (
    <>
      {button}
      {recPick && !rec.rec && (
        <RecordFrom prog={prog} first={prog.s + recFirst * 60000} onRecord={(t) => { setRecPick(false); rec.onRecord(t); }} onClose={() => setRecPick(false)} />
      )}
    </>
  );
}
