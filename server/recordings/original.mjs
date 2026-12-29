// GET /rec/:id/file: the recording as Dispatcharr saved it, with seeking (?download=1 to save it).
import http from 'node:http';
import https from 'node:https';
import { userAgent } from '../outside.mjs';
import { DISPATCHARR } from '../config.mjs';
import { login } from '../dispatcharr.mjs';
import { json } from '../respond.mjs';

export async function original(id, user, req, res) {
  const url = new URL(req.url, 'http://x');
  const token = await login(user.u, user.p);
  if (!token) return json(res, 502, { error: 'Sign-in to the server failed' });
  const headers = { authorization: 'Bearer ' + token, 'user-agent': userAgent() };
  if (req.headers.range) headers.range = req.headers.range;
  const up = (DISPATCHARR.protocol === 'https:' ? https : http).request(
    { host: DISPATCHARR.hostname, port: DISPATCHARR.port, method: req.method, path: `/api/channels/recordings/${id}/file/`, headers },
    (r) => {
      const h = {};
      for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'content-disposition']) if (r.headers[k]) h[k] = r.headers[k];
      if (url.searchParams.get('download')) h['content-disposition'] = (h['content-disposition'] || 'inline').replace(/^inline/, 'attachment');
      res.writeHead(r.statusCode, h);
      r.pipe(res);
    },
  );
  up.on('error', () => { if (!res.headersSent) json(res, 502, { error: 'Server unreachable' }); else res.end(); });
  res.on('close', () => up.destroy());
  return up.end();
}
