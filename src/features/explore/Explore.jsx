import { useEffect, useRef, useState } from 'react';
import ProgCard from '../../components/cards/ProgCard.jsx';
import Rail from '../../components/cards/Rail.jsx';
import Button from '../../components/ui/Button.jsx';
import { StarFilled } from '../../components/ui/Icons.jsx';
import Loading from '../../components/ui/Loading.jsx';
import CategoryPicker from '../home/CategoryPicker.jsx';
import { exploreRows } from './rows.js';
import './Explore.css';

const PAGE = 10;   // rows come in ten at a time, more as the page reaches the end

// Explore, as on the Android TV app: rows of programmes by category (rows.js). On now plays, and has a round (i) in the
// corner for the programme's details (record, watch from the start); the rest open their details.
export default function Explore({ channels, groups, favs, progsFor, now, onPick, onInfo, favCats, onFavCats }) {
  const [picking, setPicking] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const end = useRef(null);
  const rows = exploreRows({ channels, groups, progsFor, now, favs, favCats });
  const more = limit < rows.length;
  useEffect(() => {
    if (!more || !end.current) return undefined;
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) setLimit((n) => n + PAGE); }, { rootMargin: '600px' });
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [more, limit]);

  return (
    <div className="explore">
      {picking && <CategoryPicker channels={channels} progsFor={progsFor} chosen={favCats || []} onChange={onFavCats} onClose={() => setPicking(false)} />}
      <div className="explore__head">
        <p className="muted">Live now and coming up, by category</p>
        <Button onClick={() => setPicking(true)} icon={<StarFilled size={14} />}>Favourite categories</Button>
      </div>
      {rows.slice(0, limit).map((r) => (
        <Rail key={r.key} title={r.title} help={r.favourite ? <span className="explore__fav" aria-label="Favourite category"><StarFilled size={14} /></span> : null}>
          {r.items.map(({ c, p, live }) => (
            <ProgCard key={c.id + ':' + p.s} channel={c} prog={p} now={now}
              onClick={() => (live ? onPick(c) : onInfo(c, p, false))}
              onInfo={live ? () => onInfo(c, p, false) : undefined} />
          ))}
        </Rail>
      ))}
      {more && <div ref={end} />}
      {!rows.length && (channels.length ? <p className="empty">Nothing in the guide for the next few hours</p> : <Loading />)}
    </div>
  );
}
