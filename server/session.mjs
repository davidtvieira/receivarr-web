// POST /session {u, p, check}: the browser hands over the viewer's Xtream login once per page load. `check` (signing in,
// Refresh, Try again) asks Dispatcharr's login anew; opening the page goes by what is known here. The answer says what this
// person may do: { token, level: 0 streamer | 1 standard | 10 admin, dvr: 'none' | 'view' | 'manage', account },
// { token: null, signedOut } (a pass this server can't open: the viewer has to sign in again),
// or { token: null, mismatch } (mismatch: the XC password is right but Dispatcharr's own login refuses it). Sessions live in memory for 12 h. With a companion, a session is opened
// there too and used for its routes (the browser only ever holds this server's token).
import { randomBytes } from 'node:crypto';
import { api, checkLogin, login, refused, unsure, validLogin } from './dispatcharr.mjs';
import { companionJson } from './companion.mjs';
import { XTREAM } from './config.mjs';
import { m3uLogin } from './m3u/index.mjs';
import { isPlaylistLogin, playlist, sourceOf } from './m3u/playlist.mjs';
import { isPass, open } from './pass.mjs';
import { json, readBody } from './respond.mjs';

const SESSION_MS = 12 * 3600e3, CHECK_MS = 10 * 60e3;
const PER_PLAYLIST = 20, MOST = 2000;   // sessions at once: a playlist needs no account, so anyone could go on opening them
const sessions = new Map();

function keep(token, session) {
  for (const [t, s] of sessions) if (s.exp < Date.now()) sessions.delete(t);
  if (session.m3u) {
    const same = [...sessions].filter(([, s]) => s.p === session.p);
    for (const [t] of same.slice(0, Math.max(0, same.length - PER_PLAYLIST + 1))) sessions.delete(t);   // the oldest; its page opens another
  }
  while (sessions.size >= MOST) sessions.delete(sessions.keys().next().value);
  sessions.set(token, session);
}

// Dispatcharr's own rule (apps/channels/dvr_access.py).
function dvrOf(me) {
  const level = +me.user_level || 0;
  if (level >= 10 || me.is_superuser) return 'manage';
  if (level < 1) return 'none';
  const v = me.custom_properties?.dvr_access;
  return ['none', 'view', 'manage'].includes(v) ? v : 'view';
}

// The providers behind this viewer's channels and when each runs out: numbered, never their names, logins or URLs.
// null when not allowed (streamers).
async function providersOf(user) {
  const [list, chans] = await Promise.all([api(user, '/api/m3u/accounts/'), api(user, '/api/channels/channels/?page_size=10000&include_streams=true')]);
  if (!Array.isArray(list)) return null;
  const rows = Array.isArray(chans) ? chans : chans?.results;
  const mine = Array.isArray(rows) ? new Set(rows.flatMap((c) => (c.streams || []).map((s) => s?.m3u_account)).filter((x) => x != null)) : null;
  return list.filter((a) => a.is_active !== false && (!mine || mine.has(a.id)))
    .flatMap((a) => (a.profiles || []).filter((p) => p.is_active !== false && p.exp_date).map((p) => ({ expires: p.exp_date, streams: +p.max_streams || 0 })))
    .sort((x, y) => Date.parse(x.expires) - Date.parse(y.expires))
    .map((x, i) => ({ name: `Provider ${i + 1}`, ...x }));
}

async function accountOf(user, me) {
  const cp = me.custom_properties || {};
  return {
    providers: await providersOf(user),
    name: [me.first_name, me.last_name].filter(Boolean).join(' ') || null,
    email: me.email || null,
    level: +me.user_level || 0,
    streamLimit: +me.stream_limit || 0,
    catchup: cp.catchup_enabled !== false,
    movies: !!cp.vod_movies_enabled,
    series: !!cp.vod_series_enabled,
    hideAdult: !!cp.hide_adult_content,
  };
}

export async function startSession(req, res) {
  const { u, p: sent, check } = await readBody(req);
  const p = isPass(sent) ? open(sent) : sent;
  if (p === null) return json(res, 200, { token: null, retry: false, signedOut: true });
  if (isPlaylistLogin(p) || !XTREAM) {   // a playlist has no accounts: the sign-in is the whole session
    if (!m3uLogin(u, p)) return json(res, 200, { token: null });
    await playlist(sourceOf(p)).catch(() => null);   // read now, so the first page does not wait for it
    const token = randomBytes(24).toString('base64url');
    keep(token, { u, p, m3u: true, level: 0, dvr: 'none', streamLimit: 0, companion: '', exp: Date.now() + SESSION_MS });
    return json(res, 200, { token, level: 0, dvr: 'none', account: null });
  }
  if (!u || !p) return json(res, 200, { token: null, retry: false });
  // The XC password is what signs in. Asked first: a wrong one must not use up Dispatcharr's 3 logins a minute.
  const right = await checkLogin(u, p, req.socket.remoteAddress);
  if (right !== 'good') return json(res, 200, { token: null, retry: right !== 'bad', mismatch: false });
  if (!(await login(u, p, false, !!check))) return json(res, 200, { token: null, retry: unsure(u, p) && (!!check || !refused(u, p)), mismatch: refused(u, p) });
  const me = await api({ u, p }, '/api/accounts/users/me/');
  if (!me) return json(res, 200, { token: null, retry: true });
  const token = randomBytes(24).toString('base64url');
  const s = { u, p, level: +me.user_level || 0, dvr: dvrOf(me), streamLimit: +me.stream_limit || 0, companion: '', exp: Date.now() + SESSION_MS };
  keep(token, s);
  await openCompanion(s);
  return json(res, 200, { token, level: s.level, dvr: s.dvr, account: await accountOf(s, me) });
}

/** Opens (again) the companion's session for `s`; its token, or '' without one. */
export async function openCompanion(s) {
  const j = await companionJson('/session', { method: 'POST', body: JSON.stringify({ u: s.u, p: s.p }) });
  s.companion = j?.token || '';
  return s.companion;
}

/** The session behind a request, or null. */
export function userOf(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '') || new URL(req.url, 'http://x').searchParams.get('t') || '';
  const s = sessions.get(t);
  if (!s) return null;
  if (s.exp < Date.now()) { sessions.delete(t); return null; }
  if (!s.m3u && Date.now() - (s.checked ||= Date.now()) > CHECK_MS) { // behind the request: a changed password ends it
    s.checked = Date.now();
    validLogin(s.u, s.p).then((good) => { if (!good) sessions.delete(t); });
  }
  return s;
}
