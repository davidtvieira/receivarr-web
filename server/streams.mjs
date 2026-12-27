// Closing a converted stream the moment its player stops: the player tags each stream URL with ?vpid=<random id> and posts
// /stream-close?vpid=<id> when it stops (a proxy in front, such as Tailscale Serve, may not pass the cancel on).
const open = new Map(); // vpid -> Set of close functions
const closed = new Map(); // vpid -> time closed: the close can overtake the stream request itself

/** The URL without its vpid, registering how to close it; null when the player already closed this stream. */
export function track(req, res, close) {
  const u = new URL(req.url, 'http://x');
  const id = u.searchParams.get('vpid');
  if (!id) return req.url;
  u.searchParams.delete('vpid');
  if (closed.has(id)) return null;
  if (!open.has(id)) open.set(id, new Set());
  open.get(id).add(close);
  res.on('close', () => {
    const set = open.get(id);
    if (!set) return;
    set.delete(close);
    if (!set.size) open.delete(id);
  });
  return u.pathname + u.search;
}

export function closeStream(id) {
  const old = Date.now() - 120e3;
  for (const [key, at] of closed) if (at < old) closed.delete(key);
  if (!id) return;
  closed.set(id, Date.now());
  const set = open.get(id);
  if (set) {
    open.delete(id);
    for (const close of set) close();
  }
}
