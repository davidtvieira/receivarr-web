import { useEffect, useRef, useState } from 'react';
import { initials } from '../lib/format.js';

// A channel's logo as it comes, with nothing drawn around it. While it loads, a soft
// shimmering placeholder in its place; if it fails, the channel's initials.
export default function ChannelLogo({ channel }) {
  const [bad, setBad] = useState(false);
  const [ready, setReady] = useState(false);
  const img = useRef(null);
  useEffect(() => { setBad(false); setReady(!!img.current?.complete && img.current.naturalWidth > 0); }, [channel.icon]);   // already cached: no shimmer
  return channel.icon && !bad
    ? <img ref={img} className={'logo' + (ready ? '' : ' is-loading')} src={channel.icon} referrerPolicy="no-referrer" alt="" loading="lazy"
        onLoad={() => setReady(true)} onError={() => setBad(true)} />
    : <span className="logo logo--fallback">{initials(channel.name)}</span>;
}
