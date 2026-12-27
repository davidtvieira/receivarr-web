import { fold } from '../../lib/format.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import ChannelTile from '../../components/cards/ChannelTile.jsx';
import ProgCard from '../../components/cards/ProgCard.jsx';
import Rail from '../../components/cards/Rail.jsx';
import { Close, History, Search, Star, StarFilled } from '../../components/ui/Icons.jsx';
import { canReplay, isFiller, onNow } from '../../lib/programmes.js';
import { useProfileValue } from '../../lib/profile.js';
import './SearchPage.css';
import '../settings/Pages.css';

const MAX = 40, RECENT = 8;

// Search channel names and every programme in the guide. Results: matching channels, then programmes on now,
// later today and onwards, and earlier ones (marked when they can be replayed). The query is kept while you move around.
export default function SearchPage({ user, q, setQ, favs, channels, progsFor, now, playingId, onPick, onInfo, onToggleFav }) {
  const [favOnly, setFavOnly] = useState(false);
  const [recent, setRecent] = useProfileValue(user, 'searches', []);   // synced across devices
  // A search counts as made when a result is opened or Enter is pressed.
  const remember = () => {
    const text = q.trim();
    if (!text) return;
    setRecent((old) => [text, ...old.filter((x) => x.toLowerCase() !== text.toLowerCase())].slice(0, RECENT));
  };
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);
  const [debounced, setDebounced] = useState(q);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 150); return () => clearTimeout(t); }, [q]);
  const needle = fold(debounced.trim());

  const res = useMemo(() => {
    if (!needle) return null;
    const pool = favOnly ? channels.filter((c) => favs.has(c.id)) : channels;
    const chans = pool.filter((c) => fold(c.name).includes(needle)).slice(0, MAX);
    const live = [], later = [], earlier = [];
    for (const c of pool) {
      for (const p of progsFor(c.id)) {
        if (isFiller(p) || !fold(p.title).includes(needle)) continue;
        const item = { c, p };
        if (p.s <= now && now < p.e) live.push(item); else if (p.s > now) later.push(item); else if (canReplay(c, p, now)) earlier.push(item);
      }
    }
    later.sort((a, b) => a.p.s - b.p.s);
    earlier.sort((a, b) => b.p.s - a.p.s);
    return { chans, live: live.slice(0, MAX), later: later.slice(0, MAX), earlier: earlier.slice(0, MAX) };
  }, [needle, favOnly, favs, channels, progsFor, Math.floor(now / 60000)]);   // eslint-disable-line react-hooks/exhaustive-deps

  const card = ({ c, p }) => {
    const replay = canReplay(c, p, now);
    return <ProgCard key={c.id + ':' + p.s} channel={c} prog={p} now={now} canReplay={replay} onClick={() => { remember(); if (p.s <= now && now < p.e) onPick(c); else onInfo(c, p, replay); }} />;
  };
  const none = res && !res.chans.length && !res.live.length && !res.later.length && !res.earlier.length;

  return (
    <div className="search">
      <div className="search__bar">
        <label className="search__box">
          <Search size={22} />
          <input ref={input} id="search" type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') remember(); }}
            placeholder="Search channels and programmes" aria-label="Search channels and programmes" />
          {q && <button type="button" className="search__clear" onClick={() => { setQ(''); input.current?.focus(); }} aria-label="Clear search"><Close size={18} /></button>}
        </label>
        <button type="button" className={'chip' + (favOnly ? ' is-on' : '')} aria-pressed={favOnly} disabled={!favs.size} onClick={() => setFavOnly(!favOnly)}>
          <Star size={16} />Favourites
        </button>
      </div>
      {!needle && recent.length > 0 && (
        <section className="search__recent">
          <h2>Recent searches</h2>
          <div className="chips">{recent.map((x) => <button key={x} type="button" className="chip" translate="no" onClick={() => setQ(x)}><History size={16} />{x}</button>)}</div>
        </section>
      )}
      {!res && !recent.length && <p className="empty">Type a channel name or a programme title.</p>}
      {none && <p className="empty">{`Nothing matches “${debounced.trim()}”.`}</p>}
      {res?.chans.length > 0 && (
        <Rail title="Channels">
          {res.chans.map((c) => (
            <div key={c.id} className="fav ctile-fav">
              <ChannelTile channel={c} caption={c.name} sub={onNow(progsFor(c.id), now)?.title} live={c.id === playingId} onPick={(x) => { remember(); onPick(x); }} />
              <button type="button" className={'ctile-fav__star' + (favs.has(c.id) ? ' is-on' : '')} onClick={() => onToggleFav(c.id)} aria-pressed={favs.has(c.id)}
                aria-label={(favs.has(c.id) ? 'Remove ' : 'Add ') + c.name + (favs.has(c.id) ? ' from favourites' : ' to favourites')} title={favs.has(c.id) ? 'Remove from favourites' : 'Add to favourites'}>
                {favs.has(c.id) ? <StarFilled size={16} /> : <Star size={16} />}
              </button>
            </div>
          ))}
        </Rail>
      )}
      {res?.live.length > 0 && <Rail title="On now">{res.live.map(card)}</Rail>}
      {res?.later.length > 0 && <Rail title="Coming up">{res.later.map(card)}</Rail>}
      {res?.earlier.length > 0 && <Rail title="Earlier · replay">{res.earlier.map(card)}</Rail>}
    </div>
  );
}
