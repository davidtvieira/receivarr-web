import Button from '../../components/ui/Button.jsx';
import { CalendarIcon, ClockIcon, Play, TvIcon } from '../../components/ui/Icons.jsx';
import ChannelLogo from '../../components/ChannelLogo.jsx';
import ProgImage from '../../components/ProgImage.jsx';
import { useState } from 'react';
import Modal from '../../components/ui/Modal.jsx';
import { fmt } from '../../lib/format.js';
import './ProgrammeModal.css';
import RecordButton from './RecordButton.jsx';
import { day, episodeLabel, hasEpisode, length } from './programmeText.js';

// Watching a past programme: from the start, or from a time on the slider (ten minutes in to begin with).
function WatchFrom({ prog, onWatch, onClose }) {
  const minutes = Math.max(1, Math.floor((prog.e - prog.s) / 60000) - 1);
  const [off, setOff] = useState(Math.min(10, minutes));
  const at = prog.s + off * 60000;
  return (
    <Modal title="Watch" onClose={onClose}>
      <div className="rf">
        <p className="rf__what"><b>{prog.title}</b> · {fmt(prog.s)} – {fmt(prog.e)}</p>
        <Button variant="action" onClick={() => onWatch(prog)} icon={<Play size={14} />}>Watch from the start</Button>
        <input className="rf__range" type="range" min="0" max={minutes} step="1" value={off} aria-label="Start time" onChange={(e) => setOff(+e.target.value)} />
        <div className="rf__ends"><span>{fmt(prog.s)}</span><span>{fmt(prog.e)}</span></div>
        <Button onClick={() => onWatch({ ...prog, s: at })} icon={<Play size={14} />}>{`Watch from ${fmt(at)}`}</Button>
      </div>
    </Modal>
  );
}

// Details of one programme from the guide.
// watching: it is what is on screen. onLive: its channel is, live. onWatch(replay or null): null opens the channel live.
// rec (when recordings are on): { rec: this programme's recording or null, onRecord(from?), onSeries, onCancel }.
export default function ProgrammeModal({ channel, prog, now, canReplay, watching, onLive, rec, onWatch, onClose }) {
  // Some EPGs start the description with a line of season/episode, maybe a date ("S1 E39", "S1 — sex 11-dez, 06:00"): the header shows that.
  const text = (prog.description || '').trim().replace(/^S\d+\s*(E\d+)?(\s*[—–-][^\n]*)?[ \t]*(\n|$)/i, '').trim();
  const live = prog.s <= now && now < prog.e, past = prog.e <= now;
  const [img, setImg] = useState('none');   // with a picture, the date and time sit on it, over a fade
  const hasImg = img === 'loading' || img === 'ready';
  const [choosing, setChoosing] = useState(false);   // a past programme: Watch pressed, asking from where
  const soon = !live && !past;
  const canRec = rec && !past;
  const recStatus = canRec && rec.rec ? (rec.rec.status === 'recording' ? 'Recording now' : 'Scheduled to record') : '';
  const recBtn = canRec && <RecordButton prog={prog} now={now} rec={rec} />;

  const toChannel = !live && !onLive;   // not on now: its channel can still be opened
  const actions = recBtn || toChannel || (!watching && (live || (past && canReplay)));
  return (
    <Modal bare title={prog.title || 'Programme'} onClose={onClose}>
      <article className={'pm' + (hasImg ? ' has-image' : '')}>
        {/* The picture, edge to edge, fading into the dialog. */}
        <div className="pm__hero"><ProgImage src={prog.image} className="pm__img" onState={setImg} /></div>
        <div className="pm__main">
          {/* Channel and where the programme stands now. */}
          <div className="pm__chan">
            <span className="pm__logo" title={channel.name}><ChannelLogo channel={channel} /></span>
            <span className="pm__cname">{channel.name}</span>
            {live && <span className="pm__state is-live"><i />Live</span>}
            {soon && <span className="pm__state">Upcoming</span>}
            {past && <span className="pm__state">{canReplay ? 'Replay' : 'Ended'}</span>}
          </div>
          <h2 className="pm__title">{prog.title || 'Programme'}</h2>
          {hasEpisode(prog.episode) && <p className="pm__ep">{episodeLabel(prog.episode)}</p>}
          {/* When, on one line. */}
          <p className="pm__when">
            <span className="pm__item"><CalendarIcon size={15} />{day(prog.s)}</span>
            <span className="pm__item"><ClockIcon size={15} />{fmt(prog.s)} – {fmt(prog.e)}</span>
            <span className="pm__len">{length(prog.e - prog.s)}</span>
          </p>
          {live && (() => {   // progress with the time left beside it ("1 h 17 min left")
            const m = Math.max(0, Math.ceil((prog.e - now) / 60000));
            return (
              <div className="pm__progress">
                <span className="pm__bar" aria-hidden="true"><i style={{ width: Math.min(100, (now - prog.s) / (prog.e - prog.s) * 100) + '%' }} /></span>
                <span className="pm__left">{m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min left` : `${m} min left`}</span>
              </div>
            );
          })()}
          {prog.categories?.length > 0 && <p className="pm__tags">{prog.categories.map((c) => <span className="pm__tag" key={c}>{c}</span>)}</p>}
          {text ? <p className="pm__text">{text}</p> : <p className="pm__text muted">No description for this programme.</p>}
          {choosing && <WatchFrom prog={prog} onWatch={onWatch} onClose={() => setChoosing(false)} />}
          {(actions || recStatus || (past && !canReplay)) && (
            <div className="pm__foot">
              <span className="pm__status">{rec?.rec?.status === 'recording' && <i className="pm__dot" />}{recStatus || (past && !canReplay ? 'Not available to replay' : '')}</span>
              <span className="pm__buttons">
                {recBtn}
                {past && canReplay && !watching && <Button variant="action" onClick={() => setChoosing(true)} icon={<Play size={14} />}>Watch</Button>}
                {toChannel && <Button onClick={() => onWatch(null)} icon={<TvIcon size={14} />}>Watch channel</Button>}
                {live && !watching && <Button variant="action" onClick={() => onWatch(null)} icon={<Play size={14} />}>Watch</Button>}
              </span>
            </div>
          )}
        </div>
      </article>
    </Modal>
  );
}
