// An HLS channel as one MPEG-TS stream, repackaged with ffmpeg (no re-encoding), for the app, which plays MPEG-TS.
import { spawn } from 'node:child_process';
import { FFMPEG, LOG } from '../config.mjs';
import { relayedHere } from './relay.mjs';

export function remux(req, res, url) {
  const args = ['-hide_banner', '-loglevel', 'error', '-fflags', '+genpts+discardcorrupt', '-protocol_whitelist', 'http,tcp,crypto',
    '-i', relayedHere(req, url), '-map', '0:v:0?', '-map', '0:a:0?', '-c', 'copy', '-f', 'mpegts', '-flush_packets', '1', 'pipe:1'];
  const ff = spawn(FFMPEG, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  ff.stderr.on('data', (d) => { err = (err + d).slice(-300); });
  ff.on('error', (e) => { if (!res.headersSent) { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'ffmpeg: ' + e.message })); } else res.destroy(); });
  ff.on('close', () => { if (LOG && err.trim()) console.warn('REMUX ' + err.replace(/https?:\/\/\S+/g, '[stream address]').trim().split('\n').pop()); res.end(); });
  res.writeHead(200, { 'content-type': 'video/mp2t', 'cache-control': 'no-store' });
  ff.stdout.pipe(res);
  res.on('close', () => ff.kill('SIGKILL'));
}
