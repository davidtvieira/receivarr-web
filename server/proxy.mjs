// Dispatcharr's paths, passed through, so the browser has one address (no CORS, no mixed content).
import http from 'node:http';
import https from 'node:https';
import { failed, held, TOO_MANY } from './attempts.mjs';
import { CAST, DISPATCHARR, LOG, LOGO_MAX_AGE } from './config.mjs';
import { known } from './dispatcharr.mjs';
import { userAgent } from './outside.mjs';
import { withoutPassword } from './pass.mjs';
import { json } from './respond.mjs';
import { track } from './streams.mjs';

export const PROXIED = /^\/(api\/|proxy\/|output\/|player_api\.php|live\/|timeshift\/|streaming\/|xmltv\.php)/;
const STALL_MS = 20000; // a live stream that has not moved for this long: its viewer has gone

/** Passwords out of a path before it is logged. */
const masked = (url) => url.replace(/\/(live|timeshift)\/[^/]+\/[^/]+\//, '/$1/…/…/').replace(/password=[^&]*/, 'password=…');

/** The Xtream login in an address: [name, password], or null. */
function loginIn(url) {
  const { pathname, searchParams } = new URL(url, 'http://x');
  if (/^\/(player_api|xmltv)\.php$/.test(pathname)) return [searchParams.get('username') || '', searchParams.get('password') || ''];
  const m = /^\/(?:live|timeshift)\/([^/]+)\/([^/]+)\//.exec(pathname);
  try { return m && [decodeURIComponent(m[1]), decodeURIComponent(m[2])]; } catch { return ['', '']; }
}
// Lists without the account in them, passed on as they come. Any other answer to a pass is read for the password first.
const plainList = (url) => { const a = new URL(url, 'http://x').searchParams.getAll('action'); return a.length === 1 && ['get_live_categories', 'get_live_streams'].includes(a[0]); };

export function proxy(req, res) {
  const login = loginIn(req.url), ip = req.socket.remoteAddress;
  if (login && held(ip, login[0]) && !known(...login)) return json(res, 429, { error: TOO_MANY });
  const scrub = !!req.pass && req.url.startsWith('/player_api.php') && !plainList(req.url);
  let up = null;
  const path = track(req, res, () => { res.destroy(); up?.destroy(); }); // ?vpid=: the player can close it at once
  if (path === null) { res.writeHead(410); return res.end(); }
  up = (DISPATCHARR.protocol === 'https:' ? https : http).request({
    host: DISPATCHARR.hostname, port: DISPATCHARR.port, method: req.method, path,
    headers: { ...req.headers, host: DISPATCHARR.host, 'user-agent': userAgent(), ...(scrub ? { 'accept-encoding': 'identity' } : {}) },
  }, (r) => {
    if (login && r.statusCode === 401) failed(ip, login[0]);
    if (LOG) console.log(`${req.method} ${masked(path)} -> ${r.statusCode}`);
    const h = { ...r.headers };
    // Chromecast receivers fetch HLS with CORS.
    if (CAST && (/^\/live\/[^?]*\.m3u8/.test(path) || path.startsWith('/proxy/hls/'))) { h['access-control-allow-origin'] = '*'; h['access-control-expose-headers'] = '*'; }
    if (h.location && h.location.startsWith(DISPATCHARR.origin)) h.location = h.location.slice(DISPATCHARR.origin.length); // redirects stay on this address
    if (r.statusCode === 200 && /^\/api\/channels\/logos\/\d+\/cache\/?(\?|$)/.test(path)) h['cache-control'] = `public, max-age=${LOGO_MAX_AGE}`;
    // Opened by itself, a page or a picture from there must not run as part of this app.
    if (/html|xml|svg/i.test(h['content-type'] || '')) { h['content-security-policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox"; h['x-content-type-options'] = 'nosniff'; }
    if (scrub && r.statusCode === 200) {
      let text = '';
      r.setEncoding('utf8').on('data', (c) => { text += c; }).on('end', () => {
        try { text = withoutPassword(text, req); } catch { text = '{}'; }
        for (const k of ['content-length', 'transfer-encoding', 'etag']) delete h[k];
        res.writeHead(200, h);
        res.end(text);
      });
      return;
    }
    res.writeHead(r.statusCode, h);
    r.pipe(res);
    // A live stream flows all the time. A viewer who left without the connection closing (a proxy in front keeps it
    // open) stops reading and the flow pauses: hang up, or Dispatcharr goes on counting them.
    if (/^\/(live|timeshift)\//.test(path) && /mp2t|octet-stream/.test(r.headers['content-type'] || '')) {
      let last = Date.now();
      r.on('data', () => { last = Date.now(); });
      const watch = setInterval(() => {
        if (Date.now() - last < STALL_MS) return;
        clearInterval(watch);
        res.destroy();
        up.destroy();
      }, 5000);
      res.on('close', () => clearInterval(watch));
    }
  });
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
    res.end('{"error":"Server unreachable"}');
  });
  res.on('close', () => up.destroy()); // viewer left: release the stream
  req.pipe(up);
}
