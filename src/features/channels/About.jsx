import { useEffect, useRef, useState } from 'react';
import Modal from '../../components/ui/Modal.jsx';
import ChannelLogo from '../../components/ChannelLogo.jsx';
import ProgImage from '../../components/ProgImage.jsx';
import { pictureUrl } from '../../lib/picture.js';
import { CalendarIcon, ClockIcon } from '../../components/ui/Icons.jsx';
import { fmt } from '../../lib/format.js';
import RecordButton from '../guide/RecordButton.jsx';
import { day, episodeLabel, hasEpisode, length } from '../guide/programmeText.js';
import '../guide/ProgrammeModal.css';
import './About.css';

// The details of the programme on screen (live: what's on now; replay: the one being replayed or gone back to; past: opened from the guide), under the player. Laid
// out as the programme panel on the phone and TV: picture, channel, title, when, progress, tags, the summary
// and Record. No Watch: it is being watched. The card keeps one height: what doesn't fit is cut, and the summary opens
// whole in a window.
export default function About({ channel, prog, now, replay, past, rec }) {
  const [open, setOpen] = useState(false), [cut, setCut] = useState(false);
  const body = useRef(null);
  const text = (prog?.description || '').trim().replace(/^S\d+\s*(E\d+)?(\s*[—–-][^\n]*)?[ \t]*(\n|$)/i, '').trim();
  useEffect(() => { setOpen(false); }, [channel?.id, prog?.s]);
  // Is the one line cut? Checked again when the column changes width.
  useEffect(() => {
    const el = body.current;
    if (!el) return undefined;
    const seen = new ResizeObserver(() => setCut(el.scrollWidth > el.clientWidth + 1));
    seen.observe(el);
    return () => seen.disconnect();
  }, [text, channel?.id, prog?.s]);
  if (!channel) return null;
  const live = !replay && prog && prog.s <= now && now < prog.e;
  const minutesLeft = live ? Math.max(0, Math.ceil((prog.e - now) / 60000)) : 0;
  const tags = prog ? [hasEpisode(prog.episode) && episodeLabel(prog.episode), ...(prog.categories || [])].filter(Boolean) : [];
  return (
    <div className="about-wrap">
    <section className="about" key={channel.id + ':' + (prog?.s || '')}>
      {pictureUrl(prog?.image) && <div className="about__art"><ProgImage src={prog.image} className="about__img" /></div>}
      <div className="about__main">
        <div className="pm__chan">
          <span className="pm__logo" title={channel.name}><ChannelLogo channel={channel} /></span>
          <span className="pm__cname">{channel.name}</span>
          {past && <span className="pm__state">Replay</span>}
          {live && rec && <span className="about__actions"><RecordButton prog={prog} now={now} rec={rec} /></span>}
        </div>
        <h2 className="about__title">{prog?.title || channel.name}</h2>
        {prog && (
          <p className="pm__when">
            <span className="pm__item"><CalendarIcon size={15} />{day(prog.s)}</span>
            <span className="pm__item"><ClockIcon size={15} />{fmt(prog.s)} – {fmt(prog.e)}</span>
            <span className="pm__len">{length(prog.e - prog.s)}</span>
          </p>
        )}
        {live && (
          <div className="pm__progress">
            <span className="pm__bar" aria-hidden="true"><i style={{ width: Math.min(100, (now - prog.s) / (prog.e - prog.s) * 100) + '%' }} /></span>
            <span className="pm__left">{minutesLeft >= 60 ? `${Math.floor(minutesLeft / 60)} h ${minutesLeft % 60} min left` : `${minutesLeft} min left`}</span>
          </div>
        )}
        {tags.length > 0 && <p className="pm__tags">{tags.map((t) => <span className="pm__tag" key={t}>{t}</span>)}</p>}
        {text ? (
          <button type="button" className="about__text" disabled={!cut} onClick={() => setOpen(true)}>
            <span ref={body}>{text}</span>
            {cut && <b>Show more</b>}
          </button>
        ) : <p className="about__text muted">{prog ? 'No description for this programme.' : 'No guide data for this channel.'}</p>}
        {open && <Modal title={prog.title} onClose={() => setOpen(false)}><p className="about__whole">{text}</p></Modal>}
      </div>
    </section>
    </div>
  );
}
