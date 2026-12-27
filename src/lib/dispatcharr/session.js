// Dispatcharr's Xtream Codes API, used with a streamer account: sign-in, saved credentials and plain API calls.
import { applySource } from '../config.js';
import { LS } from '../storage.js';
import { statusError } from '../errorText.js';

export class AuthError extends Error {}

export const loadCred = () => LS.get('cred', null);
export const saveCred = (c) => { LS.set('cred', c); applySource(c); };
export const dropCred = () => { LS.del('cred'); applySource(null); };

/** A playlist as the sign-in the server reads it from: its address is the "password", and the name is the one in the link (else its host). */
export function playlistCred(m3u, xmltv) {
  const text = JSON.stringify({ m3u: m3u.trim(), xmltv: (xmltv || '').trim() });
  const bytes = new TextEncoder().encode(text);
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  let name = 'playlist';   // the link's own username, else its host
  try { const link = new URL(m3u.trim()); name = link.searchParams.get('username') || link.hostname; } catch { /* the server will say it is not an address */ }
  return { u: name, p: 'm3u:' + b64 };
}

/** A provider's Xtream Codes login (server, name, password) as a playlist: the playlist and the guide are at known addresses. */
export function serverCred(server, user, password) {
  const base = (/^https?:\/\//i.test(server.trim()) ? server.trim() : 'http://' + server.trim()).replace(/\/+$/, '');
  const login = `username=${encodeURIComponent(user)}&password=${encodeURIComponent(password)}`;
  return playlistCred(`${base}/get.php?${login}&type=m3u_plus&output=ts`, `${base}/xmltv.php?${login}`);
}

export const credQuery = (c) => `username=${encodeURIComponent(c.u)}&password=${encodeURIComponent(c.p)}`;

export async function xc(cred, action, extra = '') {
  const r = await fetch(`/player_api.php?${credQuery(cred)}${action ? '&action=' + action : ''}${extra}`);
  if (r.status === 401 || r.status === 403) throw new AuthError('Signed out');
  if (!r.ok) throw statusError(`${action} → ${r.status}`, r.status);
  return r.json();
}

export async function xcLogin(u, p) {
  const cred = { u, p };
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
