// Recordings as MP4 for the browser. Dispatcharr saves MKV, often with MP2 or AC-3 audio: Firefox plays no MKV and Chrome no MP2.
// On first Play the server converts a recording once with ffmpeg (video copied as is, audio to AAC stereo, index at the front so
// seeking works) into DATA_DIR/rec-cache, then serves that file with Range requests. The copy lives only while it is
// watched: each player that prepares it holds it, closing the player releases it, and the last release deletes it (so every Play
// converts again). Copies nobody has read for 3 h (a browser that closed without saying so) are swept; deleting a recording removes it.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { userAgent } from '../outside.mjs';
import { DISPATCHARR, FFMPEG, LOG, DATA_DIR } from '../config.mjs';

const DIR = path.join(DATA_DIR, 'rec-cache');
const file = (id) => path.join(DIR, `${id}.mp4`);
const running = new Map();   // id -> Promise of the conversion

// Converts recording `id` (fetched with the viewer's Dispatcharr token) unless it is already there; resolves when the MP4 is ready (rejects with a short reason).
export function prepare(id, token) {
  if (fs.existsSync(file(id))) return Promise.resolve();
  if (running.has(id)) return running.get(id);
  const job = (async () => {
    if (!token) throw new Error('No Dispatcharr login');
    fs.mkdirSync(DIR, { recursive: true });
    const tmp = file(id) + '.part';
    const t0 = Date.now();
    await new Promise((ok, fail) => {
      const ff = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-user_agent', userAgent(), '-headers', `Authorization: Bearer ${token}\r\n`,
        '-i', `${DISPATCHARR.origin}/api/channels/recordings/${id}/file/`, '-map', '0:v:0', '-map', '0:a:0?',
        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-movflags', '+faststart', '-f', 'mp4', tmp], { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      ff.stderr.on('data', (d) => { err = (err + d).slice(-400); });
      ff.on('error', (e) => fail(new Error('ffmpeg: ' + e.message)));
      ff.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exit ${code}: ${err.trim().split('\n').pop() || ''}`))));
    }).catch((e) => { fs.rmSync(tmp, { force: true }); throw e; });
    fs.renameSync(tmp, file(id));
    if (LOG) console.log(`REC ${id}: converted to MP4 in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  })().finally(() => running.delete(id));
  running.set(id, job);
  return job;
}

// Serves the converted file, with Range support (seeking).
export function serve(id, req, res) {
  used.set(id, Date.now());
  let st;
  try { st = fs.statSync(file(id)); } catch { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"error":"Not converted yet"}'); }
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let start = 0, end = st.size - 1, code = 200;
  if (m) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], end); } else if (m[2]) start = Math.max(0, st.size - +m[2]);
    if (start > end) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
    code = 206;
  }
  res.writeHead(code, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': end - start + 1, 'cache-control': 'no-store',
    ...(code === 206 ? { 'content-range': `bytes ${start}-${end}/${st.size}` } : {}) });
  if (req.method === 'HEAD') return res.end();
  const s = fs.createReadStream(file(id), { start, end });
  s.pipe(res);
  res.on('close', () => s.destroy());
}

// Players watching each copy, and when each copy was last read (for the sweep).
const holds = new Map(), used = new Map();
export const hold = (id) => { holds.set(id, (holds.get(id) || 0) + 1); used.set(id, Date.now()); };
// A player closed: the last one out deletes the copy (after its conversion, if that is still running).
export function release(id) {
  const n = (holds.get(id) || 0) - 1;
  if (n > 0) return holds.set(id, n);
  holds.delete(id);
  const gone = () => { if (!holds.get(id)) { drop(id); if (LOG) console.log(`REC ${id}: browser copy deleted (player closed)`); } };
  if (running.has(id)) running.get(id).then(gone, () => {}); else gone();
}
const SWEEP_MS = 3 * 3600e3;
setInterval(() => {
  let names = [];
  try { names = fs.readdirSync(DIR); } catch { return; }
  for (const n of names) {
    const id = n.split('.')[0];
    if (running.has(id)) continue;
    let last = used.get(id);
    if (!last) { try { last = fs.statSync(path.join(DIR, n)).mtimeMs; } catch { continue; } }
    if (Date.now() - last > SWEEP_MS) { fs.rmSync(path.join(DIR, n), { force: true }); holds.delete(id); used.delete(id); }
  }
}, 10 * 60e3).unref();

export const drop = (id) => fs.rmSync(file(id), { force: true });
// Removes converted files whose recording is gone (called with the ids Dispatcharr still has).
export function prune(ids) {
  let names = [];
  try { names = fs.readdirSync(DIR); } catch { return; }
  for (const n of names) { const id = n.split('.')[0]; if (!ids.has(id) && !running.has(id)) fs.rmSync(path.join(DIR, n), { force: true }); }
}

