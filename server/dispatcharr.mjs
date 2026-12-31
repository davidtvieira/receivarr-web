// Dispatcharr's own API as the signed-in viewer: works when their XC password is also their Dispatcharr
// password. Dispatcharr decides what each person may see and do. Logins are kept in memory only.
import { XTREAM } from './config.mjs';
import { userAgent } from './outside.mjs';
import { m3uLogin } from './m3u/index.mjs';
import { isPlaylistLogin } from './m3u/playlist.mjs';
import { createHash } from 'node:crypto';
import { DISPATCHARR } from './config.mjs';
import { failed, held } from './attempts.mjs';

// Dispatcharr allows only 3 logins a minute from one address, and every viewer's login comes from this server: keep each
// viewer's tokens, renew with the refresh token (not rate-limited), and log in again only when both are gone.
const tokens = new Map(); // user name -> { p, access, at, refresh, rat }
const ACCESS_MS = 25 * 60e3;
const REFRESH_MS = 23 * 3600e3;
let throttledUntil = 0;
export const throttled = () => Date.now() < throttledUntil;

/** When a "Retry-After" (seconds, or a date) says to come back; 20 s when it says nothing that can be read. */
export function comeBackAt(header) {
  const seconds = header ? +header : NaN;
  const at = Number.isFinite(seconds) ? Date.now() + seconds * 1000 : Date.parse(header);
  return Number.isFinite(at) ? Math.min(at, Date.now() + 3600e3) : Date.now() + 20e3;
}

const post = (path, body) => fetch(DISPATCHARR.origin + path, {
  method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': userAgent() }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
});

// Names whose last login got no real answer (Dispatcharr down or slow), as against being refused.
const unanswered = new Set();
export const unsure = (u, p) => throttled() || unanswered.has(u) || skipped.has(u + '\0' + p);

// Names whose password Dispatcharr's own login refused, though it may well be right for channels (the XC password). Not
// asked again by itself: only when the viewer signs in or presses Refresh or Try again (`again`).
const refusals = new Map(); // user name -> password
export const refused = (u, p) => refusals.get(u) === p;
// And at most twice a minute, however often they press: the 3 a minute are everybody's.
const asked = new Map(); // user name + password -> when it was refused, in the last minute
const lately = (key) => (asked.get(key) || []).filter((at) => Date.now() - at < 60e3);
const skipped = new Set(); // the logins it was too soon to ask about, the last time
function tooSoon(u, p) {
  const key = u + '\0' + p, yes = lately(key).length >= 2;
  if (yes) skipped.add(key); else skipped.delete(key);
  return yes;
}
function refuse(u, p) {
  refusals.set(u, p);
  for (const key of asked.keys()) if (!lately(key).length) asked.delete(key);
  asked.set(u + '\0' + p, [...lately(u + '\0' + p), Date.now()]);
}

// Logins asked for at once share one request: each would count against the 3 a minute.
const pending = new Map();
function freshLogin(u, p, again) {
  if (refused(u, p) && !again) return Promise.resolve(null);
  const key = u + '\0' + p;
  if (!pending.has(key)) pending.set(key, askLogin(u, p).finally(() => pending.delete(key)));
  return pending.get(key);
}

async function askLogin(u, p) {
  if (tooSoon(u, p) || throttled()) return null;
  try {
    const r = await post('/api/accounts/token/', { username: u, password: p });
    if (r.status === 429) { throttledUntil = comeBackAt(r.headers.get('retry-after')); return null; }
    if (r.status >= 500) { unanswered.add(u); return null; }
    unanswered.delete(u);
    if (r.status === 401) refuse(u, p); else refusals.delete(u);
    if (!r.ok) { tokens.delete(u); return null; }
    const j = await r.json();
    const now = Date.now();
    tokens.set(u, { p, access: j.access, at: now, refresh: j.refresh, rat: now });
    return j.access;
  } catch { unanswered.add(u); return null; }
}

async function refreshed(t) {
  try {
    const r = await post('/api/accounts/token/refresh/', { refresh: t.refresh });
    if (!r.ok) return null;
    const j = await r.json();
    t.access = j.access;
    t.at = Date.now();
    if (j.refresh) { t.refresh = j.refresh; t.rat = Date.now(); }
    return t.access;
  } catch { return null; }
}

/** A current access token, or null when Dispatcharr refuses or is rate-limiting. `force`: the last one was refused.
 *  `again`: the viewer signed in or asked: check the password itself, as it may have been changed (kept tokens go on
 *  working after that), or be right by now. */
export async function login(u, p, force = false, again = false) {
  const t = tokens.get(u);
  if (again) {
    const access = await freshLogin(u, p, true);
    if (access || tokens.get(u)?.p !== p) return access;   // no answer, or too many logins: what worked before still does
  }
  if (t && t.p === p) {
    if (!force && Date.now() - t.at < ACCESS_MS) return t.access;
    if (Date.now() - t.rat < REFRESH_MS) { const a = await refreshed(t); if (a) return a; }
  }
  return freshLogin(u, p, again);
}

/** One API call as `user` ({u, p}). The parsed JSON (true for an empty answer), or null when it fails or isn't allowed. */
export async function api(user, path, opts = {}) {
  try {
    let token = await login(user.u, user.p);
    if (!token) return null;
    const go = () => fetch(DISPATCHARR.origin + path, {
      method: opts.method || 'GET', signal: AbortSignal.timeout(8000),
      headers: { authorization: 'Bearer ' + token, 'user-agent': userAgent(), ...(opts.body ? { 'content-type': 'application/json' } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let r = await go();
    if (r.status === 401 && (token = await login(user.u, user.p, true))) r = await go();
    if (!r.ok) return null;
    const text = await r.text();
    return text ? JSON.parse(text) : true;
  } catch { return null; }
}

// Is this a real Xtream login? player_api.php answers for every account, streamers too. A good check holds for 10 min, so a
// changed password soon stops working; while Dispatcharr doesn't answer, for 12 h.
const OK_MS = 10 * 60e3, DOWN_MS = 12 * 3600e3;
const good = new Map(); // sha256(u, p) -> when it was last found right
const idOf = (u, p) => createHash('sha256').update(u + '\0' + p).digest('hex');
/** Has this login been right since the server started? Then other people's wrong ones don't hold it up. */
export const known = (u, p) => good.has(idOf(u, p));

/** 'good', 'bad', 'unknown' (Dispatcharr doesn't answer) or 'held' (too many wrong passwords from the address `ip`, or for this name). */
export async function checkLogin(u, p, ip = '') {
  if (isPlaylistLogin(p)) return m3uLogin(u, p) ? 'good' : 'bad';
  if (!XTREAM) return 'bad';
  if (typeof u !== 'string' || typeof p !== 'string' || !u) return 'bad';
  const key = idOf(u, p);
  const age = Date.now() - (good.get(key) || 0);
  if (age < OK_MS) return 'good';
  if (!good.has(key) && held(ip, u)) return 'held';
  const away = age < DOWN_MS ? 'good' : 'unknown';
  try {
    const r = await fetch(`${DISPATCHARR.origin}/player_api.php?username=${encodeURIComponent(u)}&password=${encodeURIComponent(p)}`, { headers: { 'user-agent': userAgent() }, signal: AbortSignal.timeout(8000) });
    if (r.status >= 500 || r.status === 429) return away;
    const j = r.ok ? await r.json() : null;
    if (+j?.user_info?.auth !== 1) { good.delete(key); failed(ip, u); return 'bad'; }
    good.set(key, Date.now());
    return 'good';
  } catch { return away; }
}
export const validLogin = async (u, p, ip) => (await checkLogin(u, p, ip)) === 'good';

// The channels each viewer may watch, as Dispatcharr lists them for that login. Kept 10 min; one that isn't there is looked for
// again after half a minute, as it may be new.
const lists = new Map(); // login -> { at, ids, loading }
/** May this viewer watch channel `id`? False also when Dispatcharr doesn't say. */
export async function mayWatch(u, p, id) {
  const key = idOf(u, p), now = Date.now();
  for (const [k, l] of lists) if (!l.loading && now - l.at > OK_MS) lists.delete(k);
  let l = lists.get(key);
  if (l && !l.loading && (l.ids.has(id) || now - l.at < 30e3)) return l.ids.has(id);
  if (!l) lists.set(key, l = { at: 0, ids: new Set(), loading: null });
  l.loading ||= fetch(`${DISPATCHARR.origin}/player_api.php?username=${encodeURIComponent(u)}&password=${encodeURIComponent(p)}&action=get_live_streams`, { headers: { 'user-agent': userAgent() }, signal: AbortSignal.timeout(15000) })
    .then((r) => (r.ok ? r.json() : null)).then((rows) => {
      if (Array.isArray(rows)) { l.ids = new Set(rows.map((r) => String(r.stream_id))); l.at = Date.now(); } else lists.delete(key);
    }).catch(() => { lists.delete(key); }).finally(() => { l.loading = null; });
  await l.loading;
  return l.ids.has(id);
}

// The public IP Dispatcharr goes out from, as its own sidebar shows it. Cached 10 minutes per viewer.
const ips = new Map();
export async function publicIp(user) {
  if (refused(user.u, user.p)) return { ip: '' };
  const c = ips.get(user.u);
  if (c && Date.now() - c.at < (c.body.ip ? 600e3 : 20e3)) return c.body;
  const e = await api(user, '/api/core/settings/env/');
  const body = e && e.public_ip && !String(e.public_ip).startsWith('Error') ? { ip: e.public_ip, country: e.country_code || '', city: e.city || '' } : { ip: '' };
  ips.set(user.u, { at: Date.now(), body });
  return body;
}
