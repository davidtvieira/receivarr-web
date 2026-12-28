// A viewer's M3U playlist (a web address they entered at sign-in) as channels, and the XMLTV guide that goes with it.
// Both are read when first asked for and again when they get old; if a refresh fails, the old copy is kept.
import { createHash } from 'node:crypto';
import { outside, textOf } from '../outside.mjs';

const ATTR = /([\w-]+)="([^"]*)"/g;

const LARGEST_LIST = 50e6, LARGEST_GUIDE = 200e6;   // bytes, unpacked

/** Text from a web address; a gzip file is unpacked. */
async function read(from, most) {
  const r = await outside(from, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) { r.body.destroy(); throw new Error(`The address answered ${r.status}`); }
  return textOf(r.body, most);
}

const hash = (text, digits) => parseInt(createHash('sha1').update(text).digest('hex').slice(0, digits), 16);

/** Each channel's id comes from its stream address, so it stays the same when the playlist changes order. Two addresses that
 *  come to the same short number get a longer one, both, whichever is first. */
function withIds(channels) {
  const first = new Map(), shared = new Set(), taken = new Set();   // short number -> the address it came from
  for (const { url } of channels) { const n = hash(url, 7); if (!first.has(n)) first.set(n, url); else if (first.get(n) !== url) shared.add(n); }
  for (const c of channels) {
    let id = hash(c.url, 7);
    if (shared.has(id)) id = hash(c.url, 13);
    for (let again = 2; taken.has(id); again++) id = hash(`${c.url}\n${again}`, 13);   // the same address twice
    taken.add(id);
    c.id = id;
  }
}

/** Channels from M3U text: { id, num, name, group, logo, tvgId, url } in playlist order, plus the guide address it names. */
export function parsePlaylist(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const channels = [];
  let info = null;
  let guide = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTM3U')) {
      const a = Object.fromEntries([...line.matchAll(ATTR)].map((m) => [m[1].toLowerCase(), m[2]]));
      guide = (a['url-tvg'] || a['x-tvg-url'] || '').split(',')[0].trim();
    } else if (line.startsWith('#EXTINF')) {
      const attrs = Object.fromEntries([...line.matchAll(ATTR)].map((m) => [m[1].toLowerCase(), m[2]]));
      const comma = line.search(/,(?=[^"]*$)/);
      info = { attrs, title: comma >= 0 ? line.slice(comma + 1).trim() : '', group: '' };
    } else if (line.startsWith('#EXTGRP:')) {
      if (info) info.group = line.slice(8).trim();
    } else if (!line.startsWith('#') && info) {
      if (!/^https?:\/\//i.test(line)) { info = null; continue; }   // web addresses only: ffmpeg would also open files
      const a = info.attrs;
      channels.push({
        id: 0, url: line, name: a['tvg-name'] || info.title || `Channel ${channels.length + 1}`,
        num: Math.round(+a['tvg-chno'] || +a['channel-number'] || 0) || channels.length + 1,
        group: a['group-title'] || info.group || 'Channels', logo: a['tvg-logo'] || '', tvgId: a['tvg-id'] || '',
      });
      info = null;
    }
  }
  withIds(channels);
  return { channels, guide };
}

/** Did this sign-in come from a playlist (its "password" starts with m3u:)? */
export const isPlaylistLogin = (password) => typeof password === 'string' && password.startsWith('m3u:');

/** What a viewer entered at sign-in, kept in the browser as the "password": { m3u, xmltv }, or null when it is not one. */
export function sourceOf(password) {
  if (typeof password !== 'string' || !password.startsWith('m3u:')) return null;
  try {
    const { m3u, xmltv } = JSON.parse(Buffer.from(password.slice(4), 'base64url').toString('utf8'));
    const web = (x) => typeof x === 'string' && /^https?:\/\/[^\s/]+/i.test(x) && x.length < 2000;
    return web(m3u) && (!xmltv || web(xmltv)) ? { m3u, xmltv: xmltv || '' } : null;
  } catch { return null; }
}

const TTL = 3600e3;   // a playlist and its guide are read again after an hour
const MAX = 20;       // playlists and guides kept at once
const MAX_TOTAL = 400e6;   // and characters in all of them
const kept = new Map();   // key -> { value, at, loading }

/** The oldest go until what is kept fits; never the one just read. */
function makeRoom(key) {
  let total = 0;
  for (const e of kept.values()) total += e.size || 0;
  for (const [k, e] of kept) if (total > MAX_TOTAL && k !== key && e.size) { total -= e.size; kept.delete(k); }
}

/** `load()` ({ value, size }) for `key`, kept for TTL; if reading it again fails, the old copy stays. */
async function remembered(key, load) {
  let e = kept.get(key);
  if (!e) {
    if (kept.size >= MAX) kept.delete(kept.keys().next().value);
    e = { value: undefined, at: 0, loading: null };
    kept.set(key, e);
  }
  if (e.value !== undefined && Date.now() - e.at < TTL) return e.value;
  e.loading ||= load().then(({ value, size }) => { Object.assign(e, { value, size, at: Date.now() }); makeRoom(key); }, (err) => {
    if (e.value === undefined) { kept.delete(key); throw err; }
    console.warn(`Refresh failed, keeping the old copy: ${err.message}`);
    e.at = Date.now();
  }).finally(() => { e.loading = null; });
  await e.loading;
  return e.value;
}

/** The channels of a source ({ channels, groups, byId, guide }); throws when it cannot be read. */
export const playlist = (src) => remembered('m3u ' + src.m3u, async () => {
  const text = await read(src.m3u, LARGEST_LIST), list = parsePlaylist(text);
  if (!list.channels.length) throw new Error('The playlist has no channels');
  return { size: text.length, value: { ...list, byId: new Map(list.channels.map((c) => [String(c.id), c])), groups: [...new Set(list.channels.map((c) => c.group))] } };
});

/** The guide XML: the address given, else the one the playlist names, else an empty guide. */
export const guide = (src) => remembered('xml ' + src.m3u + ' ' + src.xmltv, async () => {
  const from = src.xmltv || (await playlist(src)).guide;
  const value = from ? await read(from, LARGEST_GUIDE) : '<?xml version="1.0" encoding="UTF-8"?><tv></tv>';
  if (!/<tv[\s>/]/.test(value.slice(0, 1e4))) throw new Error('That address is not a guide');   // nothing else is passed on
  return { value, size: value.length };
});
