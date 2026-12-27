import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from '../ui/Icons.jsx';
import './cards.css';

// A titled row of cards that scrolls sideways (wheel, touch, or the arrow buttons). `help` (a small ? button) sits right after the title, `action` at the right.
// An arrow is disabled when there is nothing more that way (both, when everything fits).
export default function Rail({ title, help, action, children }) {
  const row = useRef(null);
  const [can, setCan] = useState({ left: false, right: false });
  useEffect(() => {
    const el = row.current;
    if (!el) return undefined;
    const check = () => setCan({ left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 });
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = new ResizeObserver(check); ro.observe(el);
    const mo = new MutationObserver(check); mo.observe(el, { childList: true });
    return () => { el.removeEventListener('scroll', check); ro.disconnect(); mo.disconnect(); };
  }, []);
  const by = (dir) => row.current?.scrollBy({ left: dir * (row.current.clientWidth + 16), behavior: 'smooth' });
  return (
    <section className='rail'>
      <div className='rail__head'>
        <h2 className='rail__title'>{title}{help}</h2>
        <span className='rail__spacer' />
        {action}
        <button type='button' className='rail__arrow' disabled={!can.left} onClick={() => by(-1)} aria-label={`Scroll ${title} left`}><ChevronLeft size={18} /></button>
        <button type='button' className='rail__arrow' disabled={!can.right} onClick={() => by(1)} aria-label={`Scroll ${title} right`}><ChevronRight size={18} /></button>
      </div>
      <div className='rail__row' ref={row}>{children}</div>
    </section>
  );
}
