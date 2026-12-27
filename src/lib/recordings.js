// This app's /rec/ routes (server/recordings/): Dispatcharr's recordings as the signed-in viewer (lib/dispatcharr/apiSession.js).
import { apiFetch, apiSession } from './dispatcharr/apiSession.js';
import { statusError } from './errorText.js';

async function call(cred, path, opts = {}) {
  const r = await apiFetch(cred, path.startsWith('/') ? path : '/rec/' + path, { keepalive: !!opts.keepalive, method: opts.method || 'GET', headers: opts.body ? { 'content-type': 'application/json' } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw statusError(j.error || `Recordings: HTTP ${r.status}`, r.status);
  return j;
}
const withToken = async (cred, url) => `${url}${url.includes('?') ? '&' : '?'}t=${encodeURIComponent((await apiSession(cred)).token || '')}`;

// Everything the Recordings page shows: { list, storage: { used: bytes or null, limit: bytes (0 = none) }, series }.
export const recordingOverview = (cred) => call(cred, '/recordings');
// from (optional): start recording at that time instead of the programme's start (or now).
export const scheduleRecording = (cred, channel, prog, from) => call(cred, 'schedule', { method: 'POST', body: { channelId: channel.id, start: prog.s, end: prog.e, from, title: prog.title, description: prog.description || '' } });
// Every episode of this title on this channel, now and later (a series rule on the server).
export const recordSeries = (cred, channel, prog) => call(cred, 'series', { method: 'POST', body: { channelId: channel.id, epgId: channel.epgId, title: prog.title } });
export const removeSeries = (cred, r) => call(cred, 'series?' + new URLSearchParams({ tvg_id: r.tvgId, title: r.title, ...(r.epgSourceId != null ? { epg_source_id: r.epgSourceId } : {}) }), { method: 'DELETE' });
export const stopRecording = (cred, id) => call(cred, id + '/stop', { method: 'POST' });
export const deleteRecording = (cred, id) => call(cred, String(id), { method: 'DELETE' });
// Converts a finished recording to MP4 on the server once (can take a minute for a long one); then play recordingMp4Url.
export const prepareRecording = (cred, id) => call(cred, id + '/prepare', { method: 'POST' });
// The player closed (or the page is going away, hence keepalive): the server deletes its browser copy.
export const releaseRecording = (cred, id) => call(cred, id + '/release', { method: 'POST', keepalive: true }).catch(() => {});
export const recordingMp4Url = (cred, id) => withToken(cred, `/rec/${id}/mp4`);
// The original file, for a download link (a <video> or a link can't send headers, so the token rides in the URL).
export const recordingUrl = (cred, id, download) => withToken(cred, `/rec/${id}/file${download ? '?download=1' : ''}`);

/** How full the shared recordings storage is: nearlyFull from 90 % of the limit, as in the Android apps. */
export const storageState = (st) => ({ full: st?.limit > 0 && st.used >= st.limit, nearlyFull: st?.limit > 0 && st.used >= st.limit * 0.9 });
