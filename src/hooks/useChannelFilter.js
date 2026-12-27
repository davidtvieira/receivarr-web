import { useMemo, useState } from 'react';
import { fold } from '../lib/format.js';

// Search / group / favourites filtering of the channel list.
export function useChannelFilter({ channels, favs, progsFor, epgVersion, now }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('all');
  const [favOnly, setFavOnly] = useState(false);

  const usedGroups = useMemo(() => [...new Set(channels.map((c) => c.gid))].filter(Boolean), [channels]);
  const activeGroup = group === 'all' || usedGroups.includes(group) ? group : 'all';

  const visible = useMemo(() => {
    const needle = fold(q.trim());
    const hits = new Map();   // channel id -> the first matching programme that has not ended (on now, or the next one)
    const list = channels.filter((c) => {
      if (activeGroup !== 'all' && c.gid !== activeGroup) return false;
      if (favOnly && !favs.has(c.id)) return false;
      if (!needle) return true;
      const hit = progsFor(c.id).find((p) => p.e > now && fold(p.title).includes(needle));
      if (hit) hits.set(c.id, hit);
      return hit || fold(c.name).includes(needle) || progsFor(c.id).some((p) => fold(p.title).includes(needle));
    });
    if (!needle) return list;
    // Searching: what is on now first (the one that started most recently on top), then what comes next (soonest first), then the other matches.
    const rank = (c) => { const h = hits.get(c.id); return !h ? 2 : h.s <= now ? 0 : 1; };
    return list.sort((a, b) => {
      const ra = rank(a), rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (ra === 0) return hits.get(b.id).s - hits.get(a.id).s;
      if (ra === 1) return hits.get(a.id).s - hits.get(b.id).s;
      return a.num - b.num;
    });
  }, [channels, activeGroup, favOnly, favs, q, epgVersion, Math.floor(now / 60000)]);   // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { setQ(''); setGroup('all'); setFavOnly(false); };
  return { q, setQ, group: activeGroup, setGroup, favOnly, setFavOnly, usedGroups, visible, reset };
}
