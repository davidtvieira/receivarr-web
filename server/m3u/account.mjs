// What the provider says about an Xtream Codes login inside a playlist link (.../get.php?username=&password=): how many
// streams at once and until when, which channels keep an archive (catch-up), and its timezone. Any other playlist
// can't be asked. The questions go to player_api.php, beside the link.
import { outside, textOf } from '../outside.mjs';

const FIELDS = ['max_connections', 'active_cons', 'exp_date', 'status'];   // never the provider's password or addresses

/** The login in a playlist link, or null when it is not an Xtream Codes one. */
export function xtreamOf(src) {
  const link = new URL(src.m3u);
  const username = link.searchParams.get('username'), password = link.searchParams.get('password');
  return /\/get\.php$/.test(link.pathname) && username && password ? { link, username, password } : null;
}

async function ask(x, action) {
  const api = new URL('player_api.php', x.link);
  api.search = new URLSearchParams({ username: x.username, password: x.password, ...(action ? { action } : {}) }).toString();
  const r = await outside(api, { signal: AbortSignal.timeout(action ? 30000 : 5000) });
  if (!r.ok) { r.body.destroy(); throw new Error(`player_api.php answered ${r.status}`); }
  return JSON.parse(await textOf(r.body, 50e6));
}

/** `load()` per playlist, kept for `ttl`; when the provider does not answer, what was known stays. */
function remembered(ttl, load, none) {
  const kept = new Map();   // playlist address -> { value, at }
  return async (src) => {
    const x = xtreamOf(src);
    if (!x) return none;
    const old = kept.get(src.m3u);
    if (old && Date.now() - old.at < ttl) return old.value;
    let value = old?.value ?? none;
    try { value = await load(x); } catch { /* keep what was known */ }
    if (kept.size >= 50) kept.delete(kept.keys().next().value);
    kept.set(src.m3u, { value, at: Date.now() });
    return value;
  };
}

/** The account: { info, timezone }. Asked often: the number playing changes. */
export const account = remembered(10e3, async (x) => {
  const data = await ask(x);
  const user = data?.user_info || {};
  return {
    info: Object.fromEntries(FIELDS.filter((k) => user[k] != null && user[k] !== '').map((k) => [k, String(user[k])])),
    timezone: data?.server_info?.timezone || 'UTC',
  };
}, { info: {}, timezone: 'UTC' });

/** The provider's channels that keep an archive: Map(their stream id -> days). */
export const archives = remembered(3600e3, async (x) => {
  const rows = await ask(x, 'get_live_streams');
  return new Map((Array.isArray(rows) ? rows : []).filter((r) => +r.tv_archive === 1 && +r.tv_archive_duration > 0).map((r) => [String(r.stream_id), +r.tv_archive_duration]));
}, new Map());

/** The provider's own id of a channel, from its stream address (…/<id>.ts). */
export const providerId = (url) => new URL(url).pathname.split('/').pop().replace(/\.\w+$/, '');

/** "YYYY-MM-DD:HH-MM" in UTC as the same moment on the provider's clock. */
export function onProviderClock(start, timezone) {
  const m = /^(\d{4})-(\d\d)-(\d\d):(\d\d)-(\d\d)$/.exec(start);
  if (!m) return '';
  const at = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  let parts;
  try { parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at); }
  catch { return start; }   // a timezone this machine does not know
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}:${p.hour}-${p.minute}`;
}

/** The provider's catch-up address for a channel: `minutes` from `start` (UTC); '' when it can't be asked. */
export async function timeshiftAddress(src, channelUrl, minutes, start) {
  const x = xtreamOf(src);
  if (!x || !/^\d{1,5}$/.test(minutes)) return '';
  const when = onProviderClock(start, (await account(src)).timezone);
  if (!when) return '';
  const path = ['timeshift', x.username, x.password, minutes, when, providerId(channelUrl) + '.ts'].map(encodeURIComponent).join('/');
  return new URL(path.replaceAll('%3A', ':'), x.link).href;
}
