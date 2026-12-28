// Playing from an M3U playlist instead of Dispatcharr (the sign-in screen's other mode): this server answers the Xtream API the app already speaks
// (player_api.php, xmltv.php, /live/...) from the playlist and its guide, and passes the streams on. Nothing else is needed.
import { PLAYLISTS, XTREAM } from '../config.mjs';
import { seal } from '../pass.mjs';
import { json } from '../respond.mjs';
import { track } from '../streams.mjs';
import { account, archives, providerId, timeshiftAddress } from './account.mjs';
import { guide, isPlaylistLogin, playlist, sourceOf } from './playlist.mjs';
import { relay, relayTarget, relayed } from './relay.mjs';
import { remux } from './remux.mjs';

/** The playlist a request is for: the viewer's "password" holds it. null when there is none. */
const srcOf = (p) => (PLAYLISTS ? sourceOf(p) : null);

/** Is this a playlist sign-in that is allowed (whether it can be read is found out when it is first used). */
export const m3uLogin = (u, p) => srcOf(p) !== null;

const isHls = (c) => /\.m3u8?(\?|$)/i.test(c.url);

/** The address of a channel's stream at its provider, by id; '' when there is none. */
export async function streamAddress(src, id) {
  return (await playlist(src)).byId.get(String(id))?.url || '';
}

/** Sign-in: the playlist must be readable. A request without one gets 401. */
async function playerApi(req, res, url) {
  const u = url.searchParams.get('username');
  const src = srcOf(url.searchParams.get('password'));
  if (!src) return json(res, 401, { user_info: { auth: 0 } });
  let data;
  try { data = await playlist(src); } catch (e) { return json(res, 200, { user_info: { auth: 0 }, error: `The playlist could not be read: ${e.message}` }); }
  const action = url.searchParams.get('action') || '';
  const { channels, groups } = data;
  if (!action) {
    // The limits are the provider's own, when the link can be asked; '0' = not known.
    return json(res, 200, { user_info: { auth: 1, status: 'Active', username: u, max_connections: '0', active_cons: '0', ...(await account(src)).info }, server_info: {} });
  }
  if (action === 'get_live_categories') return json(res, 200, groups.map((g, i) => ({ category_id: String(i + 1), category_name: g, parent_id: 0 })));
  if (action === 'get_live_streams') {
    const gid = new Map(groups.map((g, i) => [g, String(i + 1)]));
    const kept = await archives(src);   // catch-up: only an Xtream Codes provider says
    const days = (c) => kept.get(providerId(c.url)) || 0;
    // The logo address carries the playlist too: the browser asks for images without the sign-in.
    const key = req.pass || seal(url.searchParams.get('password'));
    return json(res, 200, channels.map((c) => ({
      num: c.num, name: c.name, stream_type: 'live', stream_id: c.id, stream_icon: c.logo ? `/m3u/logo/${c.id}?k=${encodeURIComponent(key)}` : '',
      epg_channel_id: c.tvgId, category_id: gid.get(c.group), tv_archive: days(c) ? 1 : 0, tv_archive_duration: days(c),
    })));
  }
  if (action === 'get_short_epg') return json(res, 200, { epg_listings: [] });
  return json(res, 200, []);   // movies and series: none in a playlist
}

async function xmltv(req, res, url) {
  const src = srcOf(url.searchParams.get('password'));
  if (!src) return json(res, 401, {});
  const text = await guide(src);
  // Not as XML: opened by itself, a browser would run what somebody else put in it as if it were this app's.
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
  res.end(text);
}

async function live(req, res, url) {
  const [, , , p, file] = url.pathname.split('/');
  const src = srcOf(decodeURIComponent(p || ''));
  if (!src) return json(res, 401, {});
  const address = await streamAddress(src, (file || '').replace(/\.\w+$/, ''));
  if (!address) return json(res, 404, {});
  const path = track(req, res, () => res.destroy());   // ?vpid=: the player can close it at once
  if (path === null) { res.writeHead(410); return res.end(); }
  // The app plays MPEG-TS; a channel the provider sends as HLS is repackaged (no re-encoding).
  if (isHls({ url: address }) && /\.ts$/.test(file || '')) return remux(req, res, address);
  return relay(req, res, address);
}

async function logo(req, res, url) {
  const src = srcOf(url.searchParams.get('k'));
  const channel = src && (await playlist(src)).byId.get(url.pathname.split('/')[3] || '');
  if (!channel?.logo) return json(res, 404, {});
  return /^https?:\/\//i.test(channel.logo) ? relay(req, res, channel.logo, { maxAge: 7 * 86400 }) : json(res, 404, {});
}

/** The address of a catch-up: `minutes` of channel `id` from `start` (UTC); '' when there is none. */
export async function catchupAddress(src, id, minutes, start) {
  const channel = await streamAddress(src, id);
  return channel ? timeshiftAddress(src, channel, minutes, start) : '';
}

async function timeshift(req, res, url) {
  const [, , , p, minutes, start, file] = url.pathname.split('/');
  const src = srcOf(decodeURIComponent(p || ''));
  if (!src) return json(res, 401, {});
  const address = await catchupAddress(src, (file || '').replace(/\.\w+$/, ''), minutes, decodeURIComponent(start || ''));
  if (!address) return json(res, 404, {});
  if (track(req, res, () => res.destroy()) === null) { res.writeHead(410); return res.end(); }
  return relay(req, res, address);
}

/** The request, if it is for a playlist (or for Xtream sign-in that this server does not offer); else false. */
export function m3uRoute(req, res) {
  const url = new URL(req.url, 'http://x');
  const path = url.pathname;
  const run = (work) => work.catch((e) => { console.error(`${req.method} ${path}: ${e.message}`); if (!res.headersSent) json(res, 502, { error: e.message }); else res.destroy(); });
  if (path === '/m3u/relay' || path.startsWith('/m3u/relay/')) {
    const target = PLAYLISTS && relayTarget(url.search);
    if (!target) return json(res, 403, {}), true;
    return run(relay(req, res, target)), true;
  }
  if (path.startsWith('/m3u/logo/')) return run(logo(req, res, url)), true;
  // Where the sign-in is: ?password= (the API, the guide) or the fourth part of /live/<user>/<password>/<id>.ts.
  let password = null;
  if (path === '/player_api.php' || path === '/xmltv.php') password = url.searchParams.get('password') || '';
  else if (path.startsWith('/live/') || path.startsWith('/timeshift/')) { try { password = decodeURIComponent(path.split('/')[3] || ''); } catch { password = ''; } }
  if (password === null || (!isPlaylistLogin(password) && XTREAM)) return false;
  if (path === '/player_api.php') return run(playerApi(req, res, url)), true;
  if (path === '/xmltv.php') return run(xmltv(req, res, url)), true;
  return run(path.startsWith('/timeshift/') ? timeshift(req, res, url) : live(req, res, url)), true;
}

export { relayed };
