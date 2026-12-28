// /recordings and /rec/...: Dispatcharr's recordings as the signed-in viewer, so Dispatcharr's own rules apply: streamers have none,
// standard users see the recordings of the channels they may watch (and change them only with DVR "manage"), admins all.
// With a companion, everything but the browser copy is its: each viewer's own list, the limits and the storage figure.
//   GET /recordings ({list, storage, series})   POST /rec/schedule   POST|DELETE /rec/series   POST /rec/:id/stop   DELETE /rec/:id
//   GET /rec/:id/file?t=token (the original)   POST /rec/:id/prepare, /release   GET /rec/:id/mp4?t=token (the browser copy)
import { COMPANION, RECORDINGS } from '../config.mjs';
import { api, login } from '../dispatcharr.mjs';
import { companionJson, toCompanion } from '../companion.mjs';
import { openCompanion, userOf } from '../session.mjs';
import { json, readBody } from '../respond.mjs';
import * as mp4 from './mp4.mjs';
import { original } from './original.mjs';
import { shape } from './shape.mjs';

// May this viewer open recording `id`? Asked of whoever owns the list; remembered for a minute (seeking asks again and again).
const SEEN_MS = 60e3;
const seen = new Map(); // `${user}:${id}` -> time allowed
async function canSee(user, id) {
  const k = `${user.u}:${id}`;
  if (Date.now() - (seen.get(k) || 0) < SEEN_MS) return true;
  let ok;
  if (COMPANION) {
    const ask = (t) => companionJson('/rec/list', { headers: { authorization: 'Bearer ' + t } });
    const list = (await ask(user.companion)) || (await ask(await openCompanion(user)));
    ok = !!list?.some((r) => String(r.id) === String(id));
  } else ok = !!(await api(user, `/api/channels/recordings/${id}/`));
  for (const [old, at] of seen) if (Date.now() - at >= SEEN_MS) seen.delete(old);
  if (ok) seen.set(k, Date.now());
  return ok;
}

// POST /rec/:id/prepare, /release and the converted file: always here (ffmpeg is the web server's).
async function browserCopy(user, id, what, req, res) {
  if (!(await canSee(user, id))) return json(res, 404, { error: 'Not found' });
  if (what === 'prepare') {
    mp4.hold(id); // this player now watches the copy; release lets go of it
    try { await mp4.prepare(id, await login(user.u, user.p)); return json(res, 200, { ok: true }); }
    catch (e) { console.warn(`REC ${id}: ${e.message}`); return json(res, 502, { error: 'Could not convert this recording for the browser' }); }
  }
  if (what === 'release') { mp4.release(id); return json(res, 200, { ok: true }); }
  return mp4.serve(id, req, res);
}

// What the Recordings page shows, read at once: the recordings (newest first; null when the server did not answer),
// the storage figure and the "every episode" rules (only on channels this viewer can see).
async function fromDispatcharr(user) {
  const [list, rules, chans] = await Promise.all([
    api(user, '/api/channels/recordings/'), api(user, '/api/channels/series-rules/'), api(user, '/api/channels/channels/?page_size=10000'),
  ]);
  if (!list) return null;
  const rows = (Array.isArray(list) ? list : list.results || []).map((r) => shape(r, user));
  if (user.level >= 10) mp4.prune(new Set(rows.map((r) => String(r.id)))); // only an admin's list is complete
  const mine = new Set((Array.isArray(chans) ? chans : chans?.results || []).map((c) => c.id));
  const series = (rules?.rules || []).filter((r) => !r.channel_id || mine.has(r.channel_id))
    .map((r) => ({ title: r.title || r.description || '', channelId: r.channel_id ? String(r.channel_id) : '', tvgId: r.tvg_id || '', epgSourceId: r.epg_source_id ?? null, mode: r.mode }));
  return { list: rows.sort((a, b) => b.start - a.start), storage: { used: null, limit: 0 }, series }; // storage: the companion's
}

async function fromCompanion(user) {
  const ask = (path) => companionJson('/rec/' + path, { headers: { authorization: 'Bearer ' + user.companion } });
  if (!user.companion) await openCompanion(user);
  let list = await ask('list');
  if (!list) { await openCompanion(user); list = await ask('list'); } // it restarted: sign in again
  if (!list) return null;
  const [storage, series] = await Promise.all([ask('storage'), ask('series')]);
  return { list, storage, series: series || [] };
}

export async function recordings(req, res) {
  if (!RECORDINGS) return json(res, 404, { error: 'Recordings are off' });
  const user = userOf(req);
  if (!user) return json(res, 401, { error: 'Not signed in' });
  if (user.dvr === 'none') return json(res, 403, { error: 'Your account has no access to recordings' });
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.split('/').filter(Boolean); // ['rec', ...]
  const id = /^\d+$/.test(parts[1] || '') ? parts[1] : null;
  if (id && ['prepare', 'release', 'mp4'].includes(parts[2])) return browserCopy(user, id, parts[2], req, res);
  if (url.pathname === '/recordings' && req.method === 'GET') {
    const all = await (COMPANION ? fromCompanion(user) : fromDispatcharr(user));
    return all ? json(res, 200, all) : json(res, 502, { error: 'The server did not answer' });
  }
  if (COMPANION) {
    const deleting = id && !parts[2] && req.method === 'DELETE';
    return toCompanion(req, res, { token: user.companion || (await openCompanion(user)), done: (status) => {
      if (status === 401) user.companion = ''; // it restarted: the next request signs in again
      if (deleting && status === 200) { seen.clear(); mp4.drop(id); }
    } });
  }
  const manage = user.dvr === 'manage';

  if (parts[1] === 'schedule' && req.method === 'POST') {
    if (!manage) return json(res, 403, { error: 'Your account can watch recordings but not make them' });
    const b = await readBody(req);
    const start = +b.start, end = +b.end;
    if (!/^\d+$/.test(String(b.channelId)) || !(end > start) || end < Date.now()) {
      console.warn(`REC schedule refused: ${JSON.stringify({ channelId: b.channelId, start: b.start, end: b.end, from: b.from })}`);
      return json(res, 400, { error: 'Bad programme' });
    }
    const iso = (t) => new Date(t).toISOString();
    // from: record only from that time (e.g. the second hour); the programme keeps its own times in custom_properties.
    const from = +b.from > start && +b.from < end ? +b.from : start;
    const r = await api(user, '/api/channels/recordings/', { method: 'POST', body: {
      channel: +b.channelId, start_time: iso(from), end_time: iso(end),
      custom_properties: { started_by: user.u, program: { title: String(b.title || '').slice(0, 300), description: String(b.description || '').slice(0, 4000), start_time: iso(start), end_time: iso(end) } },
    } });
    return r ? json(res, 200, shape(r, user)) : json(res, 502, { error: 'The server refused the recording' });
  }
  // Stop a series rule: Dispatcharr removes the rule and its upcoming recordings (finished ones stay).
  if (parts[1] === 'series' && req.method === 'DELETE') {
    if (!manage) return json(res, 403, { error: 'Your account can watch recordings but not make them' });
    const q = new URLSearchParams({ tvg_id: url.searchParams.get('tvg_id') || '', title: url.searchParams.get('title') || '' });
    if (url.searchParams.get('epg_source_id')) q.set('epg_source_id', url.searchParams.get('epg_source_id'));
    const r = await api(user, '/api/channels/series-rules/?' + q, { method: 'DELETE' });
    return r ? json(res, 200, { ok: true }) : json(res, 502, { error: 'The server refused' });
  }
  // Every episode: a Dispatcharr series rule (this title, exactly, on this channel's EPG), recorded on this channel.
  if (parts[1] === 'series' && req.method === 'POST') {
    if (!manage) return json(res, 403, { error: 'Your account can watch recordings but not make them' });
    const b = await readBody(req);
    const title = String(b.title || '').trim().slice(0, 300);
    if (!/^\d+$/.test(String(b.channelId)) || !title) return json(res, 400, { error: 'Bad programme' });
    // The rule matches on the channel's EPG id as Dispatcharr knows it (not the Xtream epg_channel_id, which differs).
    const ch = await api(user, `/api/channels/channels/${+b.channelId}/`);
    const epg = ch?.epg_data_id ? await api(user, `/api/epg/epgdata/${ch.epg_data_id}/`) : null;
    if (!epg?.tvg_id) return json(res, 400, { error: 'This channel has no guide data to follow' });
    const r = await api(user, '/api/channels/series-rules/', { method: 'POST', body: {
      title, title_mode: 'exact', mode: 'all', channel_id: +b.channelId, tvg_id: epg.tvg_id, ...(epg.epg_source ? { epg_source_id: epg.epg_source } : {}) } });
    return r ? json(res, 200, { ok: true }) : json(res, 502, { error: 'The server refused the series recording' });
  }
  if (!id) return json(res, 404, { error: 'Not found' });
  if (!(await canSee(user, id))) return json(res, 404, { error: 'Not found' });   // someone else's: as if it weren't there
  if (parts[2] === 'stop' && req.method === 'POST') {
    if (!manage) return json(res, 403, { error: 'Not allowed' });
    const r = await api(user, `/api/channels/recordings/${id}/stop/`, { method: 'POST', body: {} });
    return r ? json(res, 200, { ok: true }) : json(res, 502, { error: 'Could not stop it' });
  }
  if (!parts[2] && req.method === 'DELETE') {
    if (!manage) return json(res, 403, { error: 'Not allowed' });
    const r = await api(user, `/api/channels/recordings/${id}/`, { method: 'DELETE' });
    if (r) { seen.clear(); mp4.drop(id); }
    return r ? json(res, 200, { ok: true }) : json(res, 502, { error: 'Could not delete it' });
  }
  if (parts[2] === 'file' && (req.method === 'GET' || req.method === 'HEAD')) return original(id, user, req, res);
  return json(res, 404, { error: 'Not found' });
}
