import { useEffect, useState } from 'react';
import { Fullscreen } from '../../components/ui/Icons.jsx';
import './LayoutPicker.css';

// Multiview's layout buttons and its fullscreen button, in the top bar right before the Multiview toggle, so they stay put
// whatever the layout does to the player area.
const LAYOUTS = [
  ['pip', 'Picture in picture', 'M3 5h18v14H3zM5 7v10h14V7zM12 11h6v5h-6z'],
  ['row', 'Side by side', 'M3 6h5v12H3zM9.5 6h5v12h-5zM16 6h5v12h-5z'],
  ['col', 'Stacked', 'M5 3h14v5H5zM5 9.5h14v5H5zM5 16h14v5H5z'],
  ['grid', 'Grid', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'],
];

// open: Multiview is on. The buttons slide out from behind the Multiview toggle one after another when it turns on, and
// back behind it when it turns off (kept on screen for the length of that animation).
const OUT_MS = 260;
// max: the most tiles; the grid is only offered from 3 (with 2 it is the same as side by side).
export default function LayoutPicker({ open, layout, max, onLayout, onFullscreen }) {
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) { setShown(true); return undefined; }
    const t = setTimeout(() => setShown(false), OUT_MS);
    return () => clearTimeout(t);
  }, [open]);
  if (!shown && !open) return null;
  let k = 0;   // each button's place, counted from the toggle (the nearest moves first)
  const layouts = max >= 3 ? LAYOUTS : LAYOUTS.filter(([id]) => id !== 'grid');
  const n = layouts.length + (onFullscreen ? 2 : 1);
  const at = () => ({ '--k': n - 1 - k++ });
  return (
    <div className={'mv__tools' + (open ? ' is-open' : ' is-closing')}>
      <div className='mv__layouts' role='radiogroup' aria-label='Layout'>
        {layouts.map(([id, name, d]) => (
          <button key={id} style={at()} type='button' role='radio' aria-checked={layout === id} className={'mv__layout' + (layout === id ? ' is-on' : '')}
            onClick={() => onLayout(id)} title={name} aria-label={name}>
            <svg viewBox='0 0 24 24' width='17' height='17' aria-hidden='true'><path d={d} fill='currentColor' /></svg>
          </button>
        ))}
      </div>
      {onFullscreen && <button style={at()} type='button' className='mv__tool' onClick={onFullscreen} aria-label='Fullscreen' title='Multiview fullscreen'><Fullscreen size={18} /></button>}
      <span className='mv__sep' style={at()} aria-hidden='true' />
    </div>
  );
}
