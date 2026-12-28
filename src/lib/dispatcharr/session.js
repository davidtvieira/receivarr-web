// Dispatcharr's Xtream Codes API, used with a streamer account: sign-in, saved credentials and plain API calls.
import { applySource } from '../config.js';
import { cache } from '../cache.js';
import { LS } from '../storage.js';
import { statusError } from '../errorText.js';

export class AuthError extends Error {}

// { u, p, sealed, playlist?, host? }: `p` is no password but the pass the server gave for it (server/pass.mjs), which only that server
// can open.
export const loadCred = () => LS.get('cred', null);
export const saveCred = (c) => { LS.set('cred', c); applySource(c); };
export const dropCred = () => { LS.del('cred'); applySource(null); };

/** A playlist as the sign-in the server reads it from: its address is the "password", and the name is the one in the link (else its host). */
export function playlistCred(m3u, xmltv) {
  const text = JSON.stringify({ m3u: m3u.trim(), xmltv: (xmltv || '').trim() });
  const bytes = new TextEncoder().encode(text);
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  let name = 'playlist', host = '';   // the link's own username, else its host
  try { const link = new URL(m3u.trim()); host = link.host; name = link.searchParams.get('username') || link.hostname; } catch { /* the server will say it is not an address */ }
  return { u: name, p: 'm3u:' + b64, playlist: true, host };
}

/** A provider's Xtream Codes login (server, name, password) as a playlist: the playlist and the guide are at known addresses. */
export function serverCred(server, user, password) {
  const base = (/^https?:\/\//i.test(server.trim()) ? server.trim() : 'http://' + server.trim()).replace(/\/+$/, '');
  const login = `username=${encodeURIComponent(user)}&password=${encodeURIComponent(password)}`;
  return playlistCred(`${base}/get.php?${login}&type=m3u_plus&output=ts`, `${base}/xmltv.php?${login}`);
}

/** The login as the browser keeps it: the password handed to the server once, for a pass. */
export async function sealCred(cred) {
  let r;
  try { r = await fetch('/seal', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ p: cred.p }) }); } catch { throw new Error('Can’t reach the server.'); }
  if (!r.ok) throw new Error('Can’t reach the server.');
  return { ...cred, p: (await r.json()).p, sealed: true };
}

/** A login saved before there were passes: sealed too, and what was kept with it dropped (a playlist's logo addresses held the
 *  password). Left for the next time when the server doesn't answer. */
export async function sealSaved() {
  const cred = loadCred();
  if (!cred?.p || cred.sealed) return;
  let old = {};
  if (cred.p.startsWith('m3u:')) {
    old = { playlist: true, host: '' };
    try { old.host = new URL(JSON.parse(atob(cred.p.slice(4).replace(/-/g, '+').replace(/_/g, '/'))).m3u).host; } catch { /* only shown in Settings */ }
  }
  try { LS.set('cred', await sealCred({ ...cred, ...old })); if (old.playlist) await cache.clear(); } catch { /* the next time */ }
}

export const credQuery = (c) => `username=${encodeURIComponent(c.u)}&password=${encodeURIComponent(c.p)}`;

export async function xc(cred, action, extra = '') {
  const r = await fetch(`/player_api.php?${credQuery(cred)}${action ? '&action=' + action : ''}${extra}`);
  if (r.status === 401 || r.status === 403) throw new AuthError('Signed out');
  if (!r.ok) throw statusError(`${action} → ${r.status}`, r.status);
  return r.json();
}

/** Signs in with what was typed. Resolves to what the browser keeps. */
export async function xcLogin(typed) {
  const cred = await sealCred(typed);
  let r;
  try { r = await fetch(`/player_api.php?${credQuery(cred)}`); } catch { throw new Error('Can’t reach the server.'); }
  let j = null;
  try { j = await r.json(); } catch { /* not JSON */ }
  if (!r.ok || !j?.user_info || +j.user_info.auth !== 1) {
    if (j?.error) throw new Error(j.error);
    throw new Error(r.status === 403 ? 'This network isn’t allowed to use the XC API.' : 'Wrong streamer username or password.');
  }
  if (j.user_info.status && j.user_info.status !== 'Active') throw new Error('This account is ' + j.user_info.status + '.');
  return cred;
}
