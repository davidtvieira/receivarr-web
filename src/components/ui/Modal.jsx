import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Button from './Button.jsx';
import { Close } from './Icons.jsx';
import './ui.css';

// Rendered into <body> (a portal), so it centres on the screen even when opened from inside an animated page.
// wide: room for a video. lead: before the title (a logo); tag: after it (a small label).
// bare: no header bar (the content draws its own title); only a round close button over the top right corner.
export default function Modal({ title, lead, tag, wide, bare, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => {   // Escape closes only the top dialog when one is open over another
      if (e.key !== 'Escape') return;
      const all = document.querySelectorAll('.modal-backdrop');
      if (all[all.length - 1] === ref.current) onClose();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="modal-backdrop" ref={ref} onClick={onClose}>
      <div className={'modal' + (wide ? ' modal--wide' : '') + (bare ? ' modal--bare' : '')} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        {bare ? <button type="button" className="modal__x" onClick={onClose} aria-label="Close"><Close /></button> : (
          <header className="modal__head">
            <div className="modal__title">{lead}<h2>{title}</h2>{tag}</div>
            <Button variant="icon" onClick={onClose} aria-label="Close" icon={<Close />} />
          </header>
        )}
        <div className="modal__body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
