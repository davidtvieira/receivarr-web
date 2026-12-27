import { isFiller } from '../../lib/programmes.js';

const WINDOW = 3 * 60 * 60000, MAX = 30;

// Explore's rows, as on the Android TV app: programmes across every channel by what they are. One row per guide category
// (the viewer's favourite categories first, in the order picked, then every other A to Z), each with what is on now first
// and then the next three hours; favourite channels first. A guide without categories: what is on now, by channel group.
export function exploreRows({ channels, groups, progsFor, now, favs, favCats }) {
  const window = channels.flatMap((c) => progsFor(c.id)
    .filter((p) => !isFiller(p) && p.e > now && p.s < now + WINDOW)
    .map((p) => ({ c, p, live: p.s <= now })));
  const order = (a, b) => (b.live - a.live) || (a.live ? 0 : a.p.s - b.p.s) || (favs.has(b.c.id) - favs.has(a.c.id)) || (a.c.num - b.c.num);
  const row = (key, title, items, favourite) => ({ key, title, favourite, items: items.sort(order).slice(0, MAX) });

  const byCat = new Map();   // lower case → { name as the guide first spells it, items }
  for (const a of window) {
    for (const name of new Set((a.p.categories || []).map((k) => k.trim()).filter(Boolean))) {
      const k = name.toLowerCase();
      if (!byCat.has(k)) byCat.set(k, { name, items: [] });
      if (!byCat.get(k).items.includes(a)) byCat.get(k).items.push(a);
    }
  }
  const picked = (favCats || []).map((k) => k.toLowerCase());
  const rank = (k) => (picked.includes(k) ? picked.indexOf(k) : picked.length);
  if (byCat.size) {
    return [...byCat.entries()]
      .sort(([a, x], [b, y]) => rank(a) - rank(b) || x.name.localeCompare(y.name))
      .map(([k, { name, items }]) => row('cat:' + k, name[0].toUpperCase() + name.slice(1), items, picked.includes(k)));
  }
  return Object.entries(groups)
    .map(([id, name]) => row('group:' + id, name, window.filter((a) => a.live && a.c.gid === id), false))
    .filter((r) => r.items.length);
}
