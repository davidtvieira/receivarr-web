/** Every category in the guide, as [name, how many programmes carry it], the most common first. */
export function guideCategories(channels, progsFor) {
  const n = new Map();   // lower case → [as the guide first spells it, how many]
  for (const c of channels) for (const p of progsFor(c.id)) for (const k of p.categories || []) {
    const v = k.trim(), low = v.toLowerCase();
    if (v) n.set(low, [n.get(low)?.[0] || v, (n.get(low)?.[1] || 0) + 1]);
  }
  return [...n.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Which favourites the guide (`all`, from guideCategories) has nothing of now. None while it has no categories to compare with.
 *  They are never removed by themselves, as they can come back. */
export function unusedCategories(favourites, all) {
  if (!all.length) return [];
  const there = new Set(all.map(([k]) => k.toLowerCase()));
  return favourites.filter((k) => !there.has(k.trim().toLowerCase()));
}
