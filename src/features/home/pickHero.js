import { isFiller, onNow } from '../../lib/programmes.js';

// The 5 programme categories this user watches most, weighted 5..1 (Futebol 5, Filme 4, ...): from catCounts.
export const topCategories = (catCounts) =>
  new Map(Object.entries(catCounts || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c], i) => [c, 5 - i]));

// Home's big card: the programme on now that this user most likely wants to watch. Every channel's programme on now gets
// points, only from what the user chose (favourite channels and categories, not what they watch); the most points wins
// (ties: the lower channel number):
//   +20 per weight of each of its favourite categories (the user's list: first 5, then 4, 3, 2, 1)
//   +30  a favourite channel
//   -25  ends within 10 minutes (barely worth starting)
// Nothing earns a point (a new user, nothing on): the programme last watched if the guide still has it (it may have
// ended: Watch from the start with catch-up), else null (the Welcome card).
// Returns { channel, prog, score } or null.
export function pickHero({ channels, byId, progsFor, now, favs, recentIds, watchCounts, likes, lastWatched }) {
  let best = null;
  for (const c of channels) {
    const p = onNow(progsFor(c.id), now);
    if (!p || isFiller(p)) continue;   // off air ("Sem Emissão"): never the big card
    let score = 0;
    score += 20 * (p.categories || []).reduce((n, k) => n + (likes.get(k) || 0), 0);
    if (favs.has(c.id)) score += 30;
    if (p.e - now < 10 * 60e3) score -= 25;
    if (score > 0 && (!best || score > best.score || (score === best.score && (c.num || 0) < (best.channel.num || 0)))) best = { channel: c, prog: p, score };
  }
  if (best) return best;
  const c = lastWatched && byId.get(lastWatched.id);
  const p = c && progsFor(c.id).find((q) => q.s === lastWatched.s);
  const prog = p || onNow(progsFor(c?.id), now) || null;
  return c && !isFiller(prog) ? { channel: c, prog, score: 0 } : null;
}
