// A viewer's M3U playlist (a web address they entered at sign-in) as channels, and the XMLTV guide that goes with it.
// Both are read when first asked for and again when they get old; if a refresh fails, the old copy is kept.
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { USER_AGENT } from '../config.mjs';

const ATTR = /([\w-]+)="([^"]*)"/g;

/** Text from a web address; a gzip file (by its first bytes) is unpacked. */
async function read(from) {
  const r = await fetch(from, { signal: AbortSignal.timeout(60000), headers: USER_AGENT ? { 'user-agent': USER_AGENT } : {} });
  if (!r.ok) throw new Error(`The address answered ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return (buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString('utf8');
}

/** Channels from M3U text: { id, num, name, group, logo, tvgId, url } in playlist order, plus the guide address it names. */
export function parsePlaylist(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const channels = [];
  const taken = new Set();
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
      // The id comes from the stream address, so it stays the same when the playlist changes order.
      let id = parseInt(createHash('sha1').update(line).digest('hex').slice(0, 7), 16);
      while (taken.has(id)) id++;
      taken.add(id);
      const a = info.attrs;
      channels.push({
        id, url: line, name: a['tvg-name'] || info.title || `Channel ${channels.length + 1}`,
        num: Math.round(+a['tvg-chno'] || +a['channel-number'] || 0) || channels.length + 1,
        group: a['group-title'] || info.group || 'Channels', logo: a['tvg-logo'] || '', tvgId: a['tvg-id'] || '',
      });
      info = null;
    }
  }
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
const MAX = 20;       // playlists kept at once
const kept = new Map();   // key -> { value, at, loading }

/** `load()` for `key`, kept for TTL; if reading it again fails, the old copy stays. */
async function remembered(key, load) {
  let e = kept.get(key);
  if (!e) {
    if (kept.size >= MAX) kept.delete(kept.keys().next().value);
    e = { value: undefined, at: 0, loading: null };
    kept.set(key, e);
  }
  if (e.value !== undefined && Date.now() - e.at < TTL) return e.value;
  e.loading ||= load().then((v) => { e.value = v; e.at = Date.now(); }, (err) => {
    if (e.value === undefined) { kept.delete(key); throw err; }
    console.warn(`Refresh failed, keeping the old copy: ${err.message}`);
    e.at = Date.now();
  }).finally(() => { e.loading = null; });
  await e.loading;
  return e.value;
}

/** The channels of a source ({ channels, groups, byId, guide }); throws when it cannot be read. */
export const playlist = (src) => remembered('m3u ' + src.m3u, async () => {
  const list = parsePlaylist(await read(src.m3u));
  if (!list.channels.length) throw new Error('The playlist has no channels');
  return { ...list, byId: new Map(list.channels.map((c) => [String(c.id), c])), groups: [...new Set(list.channels.map((c) => c.group))] };
});

/** The guide XML: the address given, else the one the playlist names, else an empty guide. */
export const guide = (src) => remembered('xml ' + src.m3u + ' ' + src.xmltv, async () => {
  const from = src.xmltv || (await playlist(src)).guide;
  return from ? read(from) : '<?xml version="1.0" encoding="UTF-8"?><tv></tv>';
});
