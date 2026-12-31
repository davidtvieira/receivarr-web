// A small fake Dispatcharr (and, for the companion tests, companion) on a free port.
import http from 'node:http';

export async function listen(handler, port = 0) {
  const server = http.createServer(handler);
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  return { server, url: `http://127.0.0.1:${server.address().port}`, stop: () => { server.closeAllConnections(); server.close(); } };
}

export const RECORDINGS = [
  { id: 1, channel: 7, start_time: '2026-01-01T10:00:00Z', end_time: '2026-01-01T11:00:00Z', custom_properties: { started_by: 'ana', program: { title: 'Mine' } } },
  { id: 2, channel: 7, start_time: '2026-01-02T10:00:00Z', end_time: '2026-01-02T11:00:00Z', custom_properties: { started_by: 'rui', program: { title: 'Theirs' } } },
];

/** How often Dispatcharr's own login was asked. */
export const logins = { count: 0, busy: false };   // busy: it has had its 3 this minute
/** Dispatcharr passwords changed during a test: user name -> password. */
export const changed = new Map();

export function dispatcharr(req, res) {
  const url = new URL(req.url, 'http://x');
  const send = (body, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  // The users bia and gil have another password in Dispatcharr than the XC one ('secret').
  if (url.pathname === '/player_api.php') {
    const user = url.searchParams.get('username'), password = url.searchParams.get('password');
    if (password !== 'secret') return send({ error: 'Unauthorized' }, 401);
    if (url.searchParams.getAll('action').at(-1) === 'get_live_streams') return send((user === 'rui' ? [2] : [1, 2]).map((id) => ({ stream_id: id })));   // rui may not watch 1
    return send({ user_info: { auth: 1, username: user, password }, server_info: {} });
  }
  if (url.pathname === '/api/agent') return send(req.headers['user-agent']);
  if (url.pathname === '/api/drawing') { res.writeHead(200, { 'content-type': 'image/svg+xml' }); return res.end('<svg/>'); }
  if (url.pathname === '/live/ana/secret/1.ts') return res.end('TS');
  if (url.pathname === '/api/core/version/') return send({ version: '0.35.2' });
  if (url.pathname === '/test/password') { changed.set(url.searchParams.get('u'), url.searchParams.get('p')); return send({}); }
  if (url.pathname === '/test/busy') { logins.busy = url.searchParams.get('on') === '1'; return send({}); }
  if (url.pathname === '/api/accounts/token/') {
    logins.count += 1;
    if (logins.busy) { res.setHeader('retry-after', '1'); return send({}, 429); }
    let body = '';
    req.on('data', (c) => { body += c; });
    return req.on('end', () => (JSON.parse(body).password === (changed.get(JSON.parse(body).username) ?? (JSON.parse(body).username === 'bia' || JSON.parse(body).username === 'gil' ? 'another' : 'secret')) ? send({ access: 'a', refresh: 'r' }) : send({}, 401)));
  }
  if (url.pathname === '/api/accounts/users/me/') return send({ user_level: 1, stream_limit: 2, custom_properties: { dvr_access: 'manage' } });
  if (url.pathname === '/api/channels/recordings/') return send(RECORDINGS);
  if (url.pathname === '/api/channels/channels/' || url.pathname === '/api/m3u/accounts/') return send([]);
  return send({}, 404);
}
