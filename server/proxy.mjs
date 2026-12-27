// Dispatcharr's paths, passed through, so the browser has one address (no CORS, no mixed content).
import http from 'node:http';
import https from 'node:https';
import { CAST, DISPATCHARR, LOG, LOGO_MAX_AGE, USER_AGENT } from './config.mjs';
import { track } from './streams.mjs';

export const PROXIED = /^\/(api\/|proxy\/|output\/|player_api\.php|live\/|timeshift\/|streaming\/|xmltv\.php)/;
const STALL_MS = 20000; // a live stream that has not moved for this long: its viewer has gone

/** Passwords out of a path before it is logged. */
const masked = (url) => url.replace(/\/(live|timeshift)\/[^/]+\/[^/]+\//, '/$1/…/…/').replace(/password=[^&]*/, 'password=…');

export function proxy(req, res) {
  let up = null;
  const path = track(req, res, () => { res.destroy(); up?.destroy(); }); // ?vpid=: the player can close it at once
  if (path === null) { res.writeHead(410); return res.end(); }
  up = (DISPATCHARR.protocol === 'https:' ? https : http).request({
    host: DISPATCHARR.hostname, port: DISPATCHARR.port, method: req.method, path,
    headers: { ...req.headers, host: DISPATCHARR.host, ...(USER_AGENT ? { 'user-agent': USER_AGENT } : {}) },
  }, (r) => {
    if (LOG) console.log(`${req.method} ${masked(path)} -> ${r.statusCode}`);
    const h = { ...r.headers };
    // Chromecast receivers fetch HLS with CORS.
    if (CAST && (/^\/live\/[^?]*\.m3u8/.test(path) || path.startsWith('/proxy/hls/'))) { h['access-control-allow-origin'] = '*'; h['access-control-expose-headers'] = '*'; }
    if (h.location && h.location.startsWith(DISPATCHARR.origin)) h.location = h.location.slice(DISPATCHARR.origin.length); // redirects stay on this address
    if (r.statusCode === 200 && /^\/api\/channels\/logos\/\d+\/cache\/?(\?|$)/.test(path)) h['cache-control'] = `public, max-age=${LOGO_MAX_AGE}`;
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
