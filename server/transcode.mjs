// Server deinterlacing (DEINTERLACE_SERVER=true): /tc/<a stream path> plays a channel deinterlaced by ffmpeg on this server's Intel
// GPU (Quick Sync: decode, deinterlace_vaapi motion adaptive, h264_vaapi, AAC audio). Browsers don't deinterlace; native players do.
// There is no CPU engine: when the GPU can't be opened, or ffmpeg fails, the answer is an error (503 at the start, the connection
// ending later) and the player plays that channel straight from Dispatcharr with on-device deinterlacing instead.
// One ffmpeg per channel, shared: the first viewer of a channel starts it, everyone else who watches that channel
// (catch-up: the same programme from the same start) joins the same output, and it stops a few seconds after the last
// one leaves. It pulls from Dispatcharr with the first viewer's account. At most DEINT_MAX channels at once.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { DEINTERLACE_SERVER, DEINT_MAX, DISPATCHARR, FFMPEG, GPU_DEVICE, LOG } from './config.mjs';
import { createHash } from 'node:crypto';
import { mayWatch, validLogin } from './dispatcharr.mjs';
import { catchupAddress, streamAddress } from './m3u/index.mjs';
import { isPlaylistLogin, sourceOf } from './m3u/playlist.mjs';
import { relayedHere } from './m3u/relay.mjs';
import { userAgent } from './outside.mjs';
import { track } from './streams.mjs';

const STALL_MS = 15000;   // a viewer whose connection has not taken data for this long has gone
const LINGER_MS = 5000;   // after the last viewer leaves: keep ffmpeg this long (a reconnect or a quick channel flip back)
const CLIENT_MAX_BUF = 16 * 1024 * 1024;   // a viewer this far behind is dropped rather than slowing the others
const GOP_MAX = 12 * 1024 * 1024;   // most kept for a viewer who joins (from the last keyframe)
const VIDEO_PID = 0x100;   // ffmpeg's first stream (the video, mapped first)

const jobs = new Map();   // key (the stream path without the account) -> job
export const activeCount = () => jobs.size;
export const stopAll = () => { for (const j of [...jobs.values()]) j.end('stopping'); };
export const viewerCount = () => [...jobs.values()].reduce((n, j) => n + j.clients.size, 0);

// The GPU can be used when its device opens (the container must have /dev/dri passed through).
export function gpuUsable() {
  try { fs.accessSync(GPU_DEVICE, fs.constants.R_OK | fs.constants.W_OK); return true; } catch { return false; }
}
// Why a new channel can't be converted, or '' when it can.
const refusal = () => (!gpuUsable() ? `The server's GPU (${GPU_DEVICE}) is not available` : jobs.size >= DEINT_MAX ? `Too many server-converted channels (${DEINT_MAX} at a time)` : '');

// '/live/<user>/<pass>/123.ts' -> 'live/123.ts'; '/timeshift/<user>/<pass>/60/<start>/123.ts' -> 'timeshift/60/<start>/123.ts'
// A playlist's channel numbers are its own: the same one in another playlist is another channel.
function keyOf(inner) {
  const key = inner.replace(/^\/(live|timeshift)\/[^/]+\/[^/]+\//, '$1/'), password = loginOf(inner)[1];
  return isPlaylistLogin(password) ? `${createHash('sha256').update(password).digest('hex').slice(0, 16)}/${key}` : key;
}

// The Xtream login in a stream path ([] when it can't be read).
function loginOf(inner) {
  try { return inner.split('/').slice(2, 4).map(decodeURIComponent); } catch { return []; }
}

function ffmpegArgs(url, ua) {
  return ['-init_hw_device', `vaapi=va:${GPU_DEVICE}`, '-hwaccel', 'vaapi', '-hwaccel_device', 'va', '-hwaccel_output_format', 'vaapi',
    '-hide_banner', '-loglevel', 'warning', '-fflags', '+genpts+discardcorrupt', '-user_agent', ua,
    '-protocol_whitelist', 'http,https,tcp,tls,crypto', '-i', url, '-map', '0:v:0', '-map', '0:a:0?',
    '-vf', 'deinterlace_vaapi=mode=motion_adaptive:rate=frame:auto=1',   // only frames flagged interlaced are touched
    // Alder Lake-N encodes H.264 only in low-power mode; ~6 Mb/s average, like x264 at CRF 23 on busy 1080 pictures.
    '-c:v', 'h264_vaapi', '-low_power', '1', '-rc_mode', 'VBR', '-b:v', '6M', '-maxrate', '9M', '-bufsize', '9M', '-g', '50', '-bf', '0',
    '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-f', 'mpegts', '-mpegts_flags', '+pat_pmt_at_frames', '-flush_packets', '1', 'pipe:1'];
}

// Splits ffmpeg's MPEG-TS output into 188-byte packets and keeps the stream from the last keyframe (with the PAT/PMT
// written just before it), so a viewer who joins gets a picture straight away instead of waiting for the next one.
function startJob(key, from, ua) {
  const tag = `TC ${key}`;
  const job = { key, ff: null, sent: false, clients: new Set(), gop: [], gopBytes: 0, pending: [], rest: null, linger: null, done: false };
  jobs.set(key, job);

  const end = (why) => {
    if (job.done) return;
    job.done = true; clearTimeout(job.linger); clearInterval(job.stall);
    if (jobs.get(key) === job) jobs.delete(key);
    job.ff.kill('SIGKILL');
    for (const c of job.clients) c.res.end();
    job.clients.clear();
    if (LOG) console.log(`${tag} ended: ${why} (${jobs.size} channel(s) converting)`);
  };
  job.end = end;

  const launch = () => {
    const ff = spawn(FFMPEG, ffmpegArgs(from, ua), { stdio: ['ignore', 'pipe', 'pipe'] });
    job.ff = ff;
    if (LOG) console.log(`${tag} started on the GPU (${jobs.size} channel(s) converting)`);
    let err = '';
    ff.stderr.on('data', (d) => { err = (err + d).slice(-400); });
    const masked = () => err.replace(/\/(live|timeshift)\/[^/\s]+\/[^/\s]+\//g, '/$1/…/…/').replace(/https?:\/\/\S+/g, '[stream address]');   // ffmpeg prints the upstream URL, credentials included
    const lastErr = () => masked().trim().split('\n').pop();
    ff.on('error', (e) => { if (ff === job.ff) end('ffmpeg: ' + e.message); });
    ff.on('close', (code) => {
      if (ff !== job.ff || job.done) return;
      end(code ? `ffmpeg exit ${code}: ${lastErr()}` : 'stream ended');
    });
    ff.stdout.on('data', (chunk) => { if (ff === job.ff) onData(chunk); });
  };

  const onData = (chunk) => {
    job.sent = true;
    const buf = job.rest ? Buffer.concat([job.rest, chunk]) : chunk;
    const whole = buf.length - (buf.length % 188);
    job.rest = whole < buf.length ? buf.subarray(whole) : null;
    for (let i = 0; i < whole; i += 188) {
      const p = buf.subarray(i, i + 188);
      const pid = ((p[1] & 0x1f) << 8) | p[2];
      if (pid === 0) {   // a PAT: what came before it is complete
        for (const q of job.pending) { job.gop.push(q); job.gopBytes += 188; }
        job.pending = [];
      } else if (pid === VIDEO_PID && (p[3] & 0x20) && p[4] > 0 && (p[5] & 0x40) && job.pending.length) {
        job.gop = []; job.gopBytes = 0;   // a keyframe: a joining viewer starts at the PAT/PMT just before it
      }
      job.pending.push(p);
    }
    if (job.gopBytes > GOP_MAX) { job.gop = []; job.gopBytes = 0; }
    const out = buf.subarray(0, whole);
    if (!out.length) return;
    for (const c of job.clients) {
      if (c.res.writableLength > CLIENT_MAX_BUF) { console.warn(`${tag} a viewer fell too far behind: dropped`); c.res.destroy(); continue; }
      c.res.write(out);
    }
  };
  launch();

  // A viewer can vanish without the connection closing (a proxy such as Tailscale Serve keeps it open): nothing reads,
  // the send buffer stays full. Drop such a viewer after STALL_MS (the others go on).
  job.stall = setInterval(() => {
    const now = Date.now();
    for (const c of job.clients) {
      if (!c.res.writableNeedDrain) { c.stuck = 0; continue; }
      if (!c.stuck) c.stuck = now;
      else if (now - c.stuck > STALL_MS) { console.warn(`${tag} a viewer read nothing for ${STALL_MS / 1000} s: dropped`); c.res.destroy(); }
    }
  }, 2000);
  return job;
}

/** What ffmpeg reads: Dispatcharr's address for the stream, or the playlist's own. */
const upstream = async (req, inner) => {
  const password = loginOf(inner)[1];
  if (!isPlaylistLogin(password)) return DISPATCHARR.origin + inner;
  const parts = inner.split('/');   // /live/u/p/<id>.ts or /timeshift/u/p/<minutes>/<start>/<id>.ts
  const id = parts[parts.length - 1].replace(/\.\w+$/, '');
  const address = await (parts[1] === 'timeshift' ? catchupAddress(sourceOf(password), id, parts[4], decodeURIComponent(parts[5])) : streamAddress(sourceOf(password), id));
  return address && relayedHere(req, address);
};

export async function transcode(req, res) {
  const tracked = track(req, res, () => res.destroy());   // the player closed it (POST /stream-close)
  if (tracked === null) { res.writeHead(410); return res.end(); }   // the player closed it before it got here
  const inner = tracked.slice(3).split('?')[0];
  if (!DEINTERLACE_SERVER || !/^\/(live|timeshift)\/[^?#\s]+$/.test(inner) || inner.includes('..')) { res.writeHead(404); return res.end(); }
  // The output is shared by channel. Dispatcharr is asked for the stream as whoever started it, so for anyone who joins the
  // login and the channel are checked here. Refused, the player asks Dispatcharr for the channel itself, which has the last word.
  const [u, p] = loginOf(inner);
  if (!(await validLogin(u, p, req.socket.remoteAddress))) { res.writeHead(401); return res.end(); }
  const key = keyOf(inner), by = u + '\0' + p;
  const joins = () => jobs.has(key) && jobs.get(key).by !== by && !isPlaylistLogin(p);
  const barred = joins() && !(await mayWatch(u, p, inner.split('/').pop().replace(/\.\w+$/, '')));
  let job = jobs.get(key);
  const why = barred ? 'This channel is not on the account\'s list' : job ? '' : refusal();
  if (why) {
    if (LOG && req.method !== 'HEAD') console.warn(`TC ${key} refused: ${why}`);
    res.writeHead(503, { 'content-type': 'application/json' });
    return res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ error: why }));
  }
  if (req.method === 'HEAD') { res.writeHead(200, { 'content-type': 'video/mp2t', 'cache-control': 'no-store' }); return res.end(); }   // the player checking for a free slot: start nothing
  if (!job) {
    const from = await upstream(req, inner).catch(() => '');
    if (!from) { res.writeHead(404); return res.end(); }
    if (jobs.has(key)) return transcode(req, res);   // somebody started it meanwhile
    job = startJob(key, from, userAgent());
    job.by = by;
  }
  clearTimeout(job.linger); job.linger = null;

  res.writeHead(200, { 'content-type': 'video/mp2t', 'cache-control': 'no-store' });
  if (job.gop.length || job.pending.length) res.write(Buffer.concat([...job.gop, ...job.pending]));   // from the last keyframe
  const client = { res, stuck: 0 };
  job.clients.add(client);
  if (LOG) console.log(`TC ${key} viewer joined (${job.clients.size} watching)`);
  res.on('close', () => {
    if (!job.clients.delete(client) || job.done) return;
    if (LOG) console.log(`TC ${key} viewer left (${job.clients.size} watching)`);
    if (!job.clients.size) job.linger = setTimeout(() => job.end('nobody watching'), LINGER_MS);
  });
}
