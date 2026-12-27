// Dispatcharr's own API as the signed-in viewer: works when their XC password is also their Dispatcharr
// password. Dispatcharr decides what each person may see and do. Logins are kept in memory only.
import { XTREAM } from './config.mjs';
import { m3uLogin } from './m3u/index.mjs';
import { isPlaylistLogin } from './m3u/playlist.mjs';
import { createHash } from 'node:crypto';
import { DISPATCHARR } from './config.mjs';

// Dispatcharr allows only 3 logins a minute from one address, and every viewer's login comes from this server: keep each
// viewer's tokens, renew with the refresh token (not rate-limited), and log in again only when both are gone.
const tokens = new Map(); // user name -> { p, access, at, refresh, rat }
const ACCESS_MS = 25 * 60e3;
const REFRESH_MS = 23 * 3600e3;
let throttledUntil = 0;
export const throttled = () => Date.now() < throttledUntil;

const post = (path, body) => fetch(DISPATCHARR.origin + path, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
});

// Names whose last login got no real answer (Dispatcharr down or slow), as against being refused.
const unanswered = new Set();
export const unsure = (u) => throttled() || unanswered.has(u);

// Names whose password Dispatcharr's own login refused, though it may well be right for channels (the XC password). Not
// asked again by itself: only when the viewer signs in or presses Refresh or Try again (`again`).
const refusals = new Map(); // user name -> password
export const refused = (u, p) => refusals.get(u) === p;

// Logins asked for at once share one request: each would count against the 3 a minute.
const pending = new Map();
function freshLogin(u, p, again) {
  if (refused(u, p) && !again) return Promise.resolve(null);
  const key = u + '\0' + p;
  if (!pending.has(key)) pending.set(key, askLogin(u, p).finally(() => pending.delete(key)));
  return pending.get(key);
}

async function askLogin(u, p) {
  if (throttled()) return null;
  try {
    const r = await post('/api/accounts/token/', { username: u, password: p });
    if (r.status === 429) { throttledUntil = Date.now() + (+(r.headers.get('retry-after') || 20)) * 1000; return null; }
    if (r.status >= 500) { unanswered.add(u); return null; }
    unanswered.delete(u);
    if (r.status === 401) refusals.set(u, p); else refusals.delete(u);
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
      headers: { authorization: 'Bearer ' + token, ...(opts.body ? { 'content-type': 'application/json' } : {}) },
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
export async function validLogin(u, p) {
  if (isPlaylistLogin(p)) return m3uLogin(u, p);
  if (!XTREAM) return false;
  if (typeof u !== 'string' || typeof p !== 'string' || !u) return false;
  const key = createHash('sha256').update(u + '\0' + p).digest('hex');
  const age = Date.now() - (good.get(key) || 0);
  if (age < OK_MS) return true;
  try {
    const r = await fetch(`${DISPATCHARR.origin}/player_api.php?username=${encodeURIComponent(u)}&password=${encodeURIComponent(p)}`, { signal: AbortSignal.timeout(8000) });
    if (r.status >= 500 || r.status === 429) return age < DOWN_MS;
    const j = r.ok ? await r.json() : null;
    if (+j?.user_info?.auth !== 1) { good.delete(key); return false; }
    good.set(key, Date.now());
    return true;
  } catch { return age < DOWN_MS; }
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
