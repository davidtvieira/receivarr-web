// The web app's files.
import fs from 'node:fs';
import path from 'node:path';
import { WEB_DIR } from './config.mjs';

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
    res.writeHead(200, { 'content-type': TYPES[path.extname(name)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  });
  // Anything that isn't a file is the app's page.
  send(file, () => send(path.join(WEB_DIR, 'index.html'), () => {
    res.writeHead(404);
    res.end('Not found');
  }));
}
