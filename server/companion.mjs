// The optional companion server. Only its extras are asked of it; without one, none of this is used.
import http from 'node:http';
import https from 'node:https';
import { COMPANION } from './config.mjs';

/** A JSON answer of the companion's, or null (no companion, or it isn't answering). */
export async function companionJson(path, { wait = 8000, ...opts } = {}) {
  if (!COMPANION) return null;
  try {
    const r = await fetch(COMPANION.origin + path, { signal: AbortSignal.timeout(wait), ...opts });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** Passes a request on to the companion. `token`: the companion session that stands for this browser's one. */
export function toCompanion(req, res, token, done) {
  const url = new URL(req.url, 'http://x');
  const headers = { ...req.headers, host: COMPANION.host };
  if (token !== undefined) {
    if (headers.authorization) headers.authorization = 'Bearer ' + token;
    if (url.searchParams.has('t')) url.searchParams.set('t', token);
  }
  const up = (COMPANION.protocol === 'https:' ? https : http).request(
    { host: COMPANION.hostname, port: COMPANION.port, method: req.method, path: url.pathname + url.search, headers },
    (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
      done?.(r.statusCode);
    },
  );
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
    res.end('{"error":"The companion server isn’t answering"}');
  });
  res.on('close', () => up.destroy());
  req.pipe(up);
}
