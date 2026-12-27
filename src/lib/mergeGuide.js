// A new guide laid over the one there was, so nothing is lost: each channel takes the new programmes, keeps the earlier
// ones the new guide no longer lists (back to `from`), and keeps everything when the new guide has nothing for it.
export function mergeGuide(old, next, from) {
  const out = new Map();
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const fresh = next.get(id) || [], start = fresh.length ? fresh[0].s : Infinity;
    const list = [...(old.get(id) || []).filter((p) => p.e > from && p.e <= start), ...fresh];
    if (list.length) out.set(id, list);
  }
  return out;
}
