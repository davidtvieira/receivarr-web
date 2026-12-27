import { useEffect, useRef, useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import { DeintIcon } from '../../components/ui/Icons.jsx';

const MODES = [
  ['', 'Off', 'Normal stream'],
  ['browser', 'Device', 'Use device GPU'],
  ['server', 'Server', 'Use the server\'s GPU (works on every device)'],
];

// Deinterlacing for choppy 1080i channels, switched while watching. The choice is kept in this browser.
// The Server choice is listed only when DEINTERLACE_SERVER=true.
export default function DeintMenu({ mode, onMode, server }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const label = MODES.find(([id]) => id === mode)?.[1] || 'Off';
  return (
    <div className="trackmenu" ref={root}>
      <Button variant="icon" active={!!mode} onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}
        aria-label={'Deinterlace: ' + label} title={'Deinterlace: ' + label} icon={<DeintIcon />} />
      {open && (
        <div className="trackmenu__panel" role="menu">
          <div className="trackmenu__label">Deinterlace</div>
          {MODES.filter(([id]) => id !== 'server' || server).map(([id, name, hint]) => (
            <button key={id || 'off'} type="button" role="menuitemradio" aria-checked={mode === id} className={'trackmenu__item' + (mode === id ? ' is-on' : '')}
              onClick={() => { onMode(id); setOpen(false); }}>
              <span>{name}</span><small className="trackmenu__hint">{hint}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
