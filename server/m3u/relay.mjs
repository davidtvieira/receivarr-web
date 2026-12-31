// Passes a stream, logo or playlist from the provider on to the browser, so it has one address (no CORS, no mixed
// content). Playlists are rewritten so their segments come back through here too, and only addresses this server
// wrote itself can be fetched this way (each carries a signature made with a key that lives as long as the server).
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { LOG } from '../config.mjs';
import { chosenAgent, outside, textOf } from '../outside.mjs';

const KEY = randomBytes(32);
const STALL_MS = 20000;   // a stream that has not moved for this long: its viewer has gone

const sign = (url) => createHmac('sha256', KEY).update(url).digest('base64url');

/** The address of `url` through this server. It ends as the original does (.ts, .m3u8): newer ffmpegs go by that. */
export function relayed(url) {
  let ext = '';
  try { ext = /^\.\w{1,5}$/.exec(path.posix.extname(new URL(url).pathname))?.[0] || ''; } catch { /* no address: refused when it is asked for */ }
  const agent = chosenAgent.getStore();   // ffmpeg brings no cookie
  return `/m3u/relay/x${ext}?u=${encodeURIComponent(url)}&s=${sign(url)}${agent ? '&a=' + encodeURIComponent(encodeURIComponent(agent)) : ''}`;
}
/** The same for a program on this machine (ffmpeg), so it reaches nothing this server wouldn't. */
export const relayedHere = (req, url) => `http://127.0.0.1:${req.socket.localPort}${relayed(url)}`;

/** The address in a request to /m3u/relay, or '' when its signature is wrong. */
export function relayTarget(search) {
  const q = new URLSearchParams(search);
  const url = q.get('u') || '', s = q.get('s') || '';
  const want = Buffer.from(sign(url)), got = Buffer.from(s);
  return want.length === got.length && timingSafeEqual(want, got) && /^https?:\/\//i.test(url) ? url : '';
}

// What a browser may take it for. Anything else is only bytes: a page or a script from outside would run as if it were this app's.
const typeOf = (type) => (/^(video|audio|image)\/[\w.+-]+$|^text\/vtt$/i.test(type.split(';')[0].trim()) ? type : 'application/octet-stream');
const SAFE = { 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" };   // an SVG can hold a script

const isPlaylist = (type, url) => /mpegurl/i.test(type || '') || /\.m3u8?(\?|$)/i.test(url);

/** A playlist with every address in it through this server. */
function rewrite(text, base) {
  const through = (ref) => { try { return relayed(new URL(ref, base).href); } catch { return ref; } };
  return text.split(/\r?\n/).map((line) => {
    if (!line.trim()) return line;
    if (line.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (m, ref) => `URI="${through(ref)}"`);
    return through(line.trim());
  }).join('\n');
}

/** Answers `res` with what `url` answers. `maxAge`: seconds the browser may keep it (images). `onClose`: told when the viewer goes. */
export async function relay(req, res, url, { maxAge = 0, onClose } = {}) {
  const ac = new AbortController();
  const close = () => ac.abort();
  res.on('close', () => { close(); onClose?.(); });
  try {
    const r = await outside(url, { signal: ac.signal, headers: req.headers.range ? { range: req.headers.range } : {} });
    const type = r.headers['content-type'] || '';
    if (LOG) console.log(`${req.method} ${new URL(url).host}${new URL(url).pathname.replace(/^\/(live|timeshift|movie|series)\/[^/]+\/[^/]+\//, '/$1/…/…/').replace(/\/[^/]*[0-9a-f]{16,}[^/]*/g, '/…')} -> ${r.status}`);
    if (isPlaylist(type, r.url) && r.ok) {
      const body = rewrite(await textOf(r.body, 5e6), r.url);
      res.writeHead(200, { 'content-type': 'application/vnd.apple.mpegurl', 'cache-control': 'no-store', 'access-control-allow-origin': '*', ...SAFE });
      return res.end(body);
    }
    const h = { ...SAFE, 'content-type': typeOf(type), 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' };
    for (const k of ['content-length', 'content-range', 'accept-ranges']) if (r.headers[k]) h[k] = r.headers[k];
    res.writeHead(r.status, h);
    const { body } = r;
    if (req.method === 'HEAD') { body.destroy(); return res.end(); }
    let last = Date.now();
    body.on('data', () => { last = Date.now(); });
    const watch = setInterval(() => { if (Date.now() - last > STALL_MS && /mp2t|octet-stream|video/.test(type)) { clearInterval(watch); res.destroy(); } }, 5000);
    res.on('close', () => clearInterval(watch));
    body.on('error', () => res.destroy());
    body.pipe(res);
  } catch (e) {
    if (ac.signal.aborted) return;
    if (!res.headersSent) { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: e.code === 'EPRIVATE' ? e.message : 'The playlist\'s server did not answer' })); } else res.destroy();
  }
}
