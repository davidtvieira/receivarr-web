// The web app's files.
import fs from 'node:fs';
import path from 'node:path';
import { CAST, FRAME_ANCESTORS, PLAYLISTS, WEB_DIR } from './config.mjs';

// What the page may load and from where: itself, Google's cast script, and with a playlist the pictures its guide names. A script
// that got in some other way doesn't run. blob: is the video player's worker, and what it feeds the video.
const POLICY = [
  "default-src 'self'", `script-src 'self'${CAST && !PLAYLISTS ? ' https://www.gstatic.com' : ''}`, "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${PLAYLISTS ? ' http: https:' : ''}`, "media-src 'self' blob:", "font-src 'self' data:",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", `frame-ancestors 'self'${FRAME_ANCESTORS ? ' ' + FRAME_ANCESTORS : ''}`,
].join('; ');
const PAGE = { 'content-security-policy': POLICY, 'referrer-policy': 'same-origin', ...(FRAME_ANCESTORS ? {} : { 'x-frame-options': 'SAMEORIGIN' }) };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

export function serveFile(req, res) {
  let p;
  try {
    p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400);
    return res.end();
  }
  const file = path.normalize(path.join(WEB_DIR, p));
  if (file !== WEB_DIR && !file.startsWith(WEB_DIR + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  const send = (name, missing) => fs.readFile(name, (err, body) => {
    if (err) return missing();
    res.writeHead(200, { 'content-type': TYPES[path.extname(name)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', ...(path.extname(name) === '.html' ? PAGE : {}) });
    res.end(body);
  });
  // Anything that isn't a file is the app's page.
  send(file, () => send(path.join(WEB_DIR, 'index.html'), () => {
    res.writeHead(404);
    res.end('Not found');
  }));
}
