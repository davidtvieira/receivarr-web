import { useEffect, useState } from 'react';
import { pictureUrl } from '../lib/picture.js';
import { usePref } from '../lib/prefs.js';
import { canStretch } from '../features/thumbnails/stretch.js';

// A programme's picture from the EPG (lib/picture.js says where it comes from). Renders nothing when there
// is none or it fails to load, so the caller's fallback (the channel logo on a tint) shows instead.
// A picture that features/thumbnails says to stretch is marked is-squeezed and fills its box.
export default function ProgImage({ src, className, onState }) {
  const url = pictureUrl(src);
  const [state, setState] = useState(url ? 'loading' : 'none');
  const [squash, setSquash] = useState(false);
  const stretch = usePref('stretch');
  useEffect(() => { setState(url ? 'loading' : 'none'); }, [url]);
  useEffect(() => { onState?.(state); }, [state]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!url || state === 'failed') return null;
  return <img className={className + (state === 'ready' ? ' is-ready' : '') + (squash && stretch ? ' is-squeezed' : '')} src={url} alt="" loading="lazy" referrerPolicy="no-referrer"
    onLoad={(e) => { setSquash(canStretch(e.currentTarget)); setState('ready'); }} onError={() => setState('failed')} />;
}
