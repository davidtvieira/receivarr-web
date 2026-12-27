// What of the viewer's settings changed here since the server last answered (profile.js).
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const HISTORY = ['recents', 'searches'];   // newest first; only what is new is sent, so two devices don't lose each other's

/** { set, add, any }: the keys of `now` that differ from `agreed`. Keys the server never had are not changes. */
export function changes(now, agreed) {
  const set = {}, add = {};
  for (const [k, v] of Object.entries(now)) {
    if (!(k in agreed) || same(v, agreed[k])) continue;
    if (!HISTORY.includes(k) || !v.length) { set[k] = v; continue; }
    const known = v.indexOf(agreed[k][0]);
    const fresh = known < 0 ? v : v.slice(0, known);
    if (fresh.length) add[k] = fresh;
  }
  return { set, add, any: Object.keys(set).length + Object.keys(add).length > 0 };
}
