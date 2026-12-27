import { useEffect, useRef, useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import { TracksIcon } from '../../components/ui/Icons.jsx';

// Audio and subtitle tracks the player exposes. Drawn only when there is something to choose.
export default function TrackMenu({ tracks, onPick }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const pick = (kind, id) => { onPick(kind, id); setOpen(false); };
  const textOn = tracks.text.some((t) => t.active);
  return (
    <div className="trackmenu" ref={root}>
      <Button variant="icon" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label="Audio and subtitles" title="Audio and subtitles" icon={<TracksIcon />} />
      {open && (
        <div className="trackmenu__panel" role="menu">
          {tracks.audio.length > 1 && <div className="trackmenu__label">Audio</div>}
          {tracks.audio.length > 1 && tracks.audio.map((t) => (
            <button key={'a' + t.id} type="button" role="menuitemradio" aria-checked={t.active} className={'trackmenu__item' + (t.active ? ' is-on' : '')} onClick={() => pick('audio', t.id)}>{t.label}</button>
          ))}
          {tracks.text.length > 0 && <div className="trackmenu__label">Subtitles</div>}
          {tracks.text.length > 0 && <button type="button" role="menuitemradio" aria-checked={!textOn} className={'trackmenu__item' + (!textOn ? ' is-on' : '')} onClick={() => pick('text', -1)}>Off</button>}
          {tracks.text.map((t) => (
            <button key={'t' + t.id} type="button" role="menuitemradio" aria-checked={t.active} className={'trackmenu__item' + (t.active ? ' is-on' : '')} onClick={() => pick('text', t.id)}>{t.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
