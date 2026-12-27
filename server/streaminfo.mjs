// GET /stream-info?ch=<channel id>: what Dispatcharr knows about the source playing on a channel. Admins: the one playing
// now (live status is admin-only). Others: the one Dispatcharr probed last.
import { api } from './dispatcharr.mjs';
import { userOf } from './session.mjs';
import { json } from './respond.mjs';

const uuids = new Map(); // channel id -> uuid

async function liveStreamId(user, ch) {
  if (user.level < 10) return null;
  if (!uuids.has(ch)) { const c = await api(user, `/api/channels/channels/${ch}/`); if (c?.uuid) uuids.set(ch, c.uuid); }
  const uuid = uuids.get(ch);
  const st = uuid ? await api(user, `/proxy/ts/status/${uuid}`) : null;
  return st?.stream_id ?? null;
}

export async function streamInfo(req, res) {
  const user = userOf(req);
  if (!user) return json(res, 401, { error: 'Not signed in' });
  const ch = new URL(req.url, 'http://x').searchParams.get('ch') || '';
  if (!/^\d+$/.test(ch)) return json(res, 400, { error: 'Bad channel' });
  const [rows, live] = await Promise.all([api(user, `/api/channels/channels/${ch}/streams/stats/`), liveStreamId(user, ch)]);
  const list = (Array.isArray(rows) ? rows : rows?.results || []).filter((r) => r.stream_stats && Object.keys(r.stream_stats).length);
  if (!list.length) return json(res, 200, { known: false });
  const pick = list.find((r) => r.id === live) || [...list].sort((a, b) => Date.parse(b.stream_stats_updated_at || 0) - Date.parse(a.stream_stats_updated_at || 0))[0];
  const s = pick.stream_stats;
  return json(res, 200, {
    known: true, live: pick.id === live, sources: list.length, width: s.width || 0, height: s.height || 0, fps: s.source_fps || 0,
    video: s.video_codec || '', audio: s.audio_codec || '', channels: s.audio_channels || '',
    kbps: Math.round(s.ffmpeg_output_bitrate || (s.video_bitrate || 0) + (s.audio_bitrate || 0)), checked: pick.stream_stats_updated_at || null,
  });
}
