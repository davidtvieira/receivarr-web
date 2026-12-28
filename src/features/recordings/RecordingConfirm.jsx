import Button, { CancelButton } from '../../components/ui/Button.jsx';
import { CalendarIcon, ClockIcon, Close, InfoIcon, Play, RecordIcon, StopIcon, Trash } from '../../components/ui/Icons.jsx';
import ChannelLogo from '../../components/ChannelLogo.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { fmt } from '../../lib/format.js';
import '../guide/ProgrammeModal.css';

const day = (t) => new Date(t).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
const mins = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`; };

const size = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB');

// What each confirmation asks, what it says will happen, and its red button.
const KINDS = {
  stop: { title: 'Stop this recording?', note: 'What was recorded is kept.', btn: 'Stop recording', icon: <StopIcon size={14} /> },
  series: { title: 'Stop recording every episode?', note: 'Upcoming episodes won’t be recorded.', btn: 'Stop recording', icon: <StopIcon size={14} /> },
  cancel: { title: 'Cancel this recording?', note: 'It won’t be recorded.', btn: 'Cancel recording', icon: <Close size={16} /> },
  play: { title: 'Play this recording?', note: 'Converted on the server first: can take a few minutes.', btn: 'Play', icon: <Play size={14} />, detail: 'Your browser can’t play the recorded file as it is (MKV, often with MP2 or AC-3 audio), so the server makes a copy it can play: the video is kept as it is and only the sound is converted. A long recording can take a few minutes. The copy is deleted when you close the player, so this happens every time you play it.', variant: 'action' },
  delete: { title: 'Delete this recording?', note: 'The file is deleted too.', btn: 'Delete', icon: <Trash size={16} /> },
};
const STATE = { recording: 'Recording', scheduled: 'Scheduled', completed: 'Finished', stopped: 'Stopped', interrupted: 'Interrupted', failed: 'Failed', unknown: 'Unknown' };

// A recording's Stop recording / Cancel recording / Delete (and Play, which converts it on the server each time), asked first and laid out like a programme's details
// (ProgrammeModal's look): channel with the recording's state, title, when, how much is recorded and left (while it
// records), the description; then what the action does, and Cancel / the action in red.
export default function RecordingConfirm({ r, kind, channel, now, onConfirm, onClose }) {
  const k = KINDS[kind];
  const series = kind === 'series';
  const running = !series && r.status === 'recording';
  // As in the programme details: a first line of season/episode and date ("S1 — sex 11-dez, 15:00") is left out.
  const text = (r.description || '').trim().replace(/^S\d+\s*(E\d+)?(\s*[—–-][^\n]*)?[ \t]*(\n|$)/i, '').trim();
  return (
    <Modal title={k.title} onClose={onClose}>
      <article className="pm is-confirm">
        <div className="pm__main">
          <div className="pm__chan">
            <span className="pm__logo" title={channel?.name}>{channel ? <ChannelLogo channel={channel} /> : <RecordIcon size={20} />}</span>
            <span className="pm__cname">{channel?.name || (series ? 'Any channel' : 'Channel ' + r.channelId)}</span>
            <span className={'pm__state' + (running ? ' is-live' : '')}>{running && <i />}{series ? 'Every episode' : STATE[r.status] || r.status}</span>
          </div>
          <h2 className="pm__title">{r.title}</h2>
          {/* A finished recording: what was really recorded (and its size); otherwise the scheduled times */}
          {!series && (() => {
            const done = !running && r.actual, from = done ? r.actual.from : r.start, to = done ? r.actual.to : r.end;
            return (
              <p className="pm__when">
                <span className="pm__item"><CalendarIcon size={15} />{day(from)}</span>
                <span className="pm__item"><ClockIcon size={15} />{fmt(from)} – {fmt(to)}</span>
                <span className="pm__len">{mins(to - from)}</span>
                {done && r.actual.bytes > 0 && <span className="pm__len">{size(r.actual.bytes)}</span>}
              </p>
            );
          })()}
          {running && (
            <div className="pm__progress">
              <span className="pm__bar is-rec" aria-hidden="true"><i style={{ width: Math.min(100, Math.max(0, (now - r.start) / (r.end - r.start) * 100)) + '%' }} /></span>
              <span className="pm__left">{mins(now - r.start)} recorded · {mins(r.end - now)} left</span>
            </div>
          )}
          {text && <p className="pm__text">{text}</p>}
          {/* What the action does, set apart (blue for Play, red for the rest), then only the buttons */}
          <p className={'pm__notice' + (k.variant === 'primary' ? '' : ' is-danger') + (k.detail ? ' has-detail' : '')} title={k.detail}><InfoIcon size={16} /><span>{k.note}</span></p>
          <div className="pm__foot is-confirm">
            <span className="pm__buttons">
              <CancelButton onClick={onClose} />
              <Button variant={k.variant || 'danger'} onClick={onConfirm} icon={k.icon}>{k.btn}</Button>
            </span>
          </div>
        </div>
      </article>
    </Modal>
  );
}
