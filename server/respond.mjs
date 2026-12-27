// JSON in and out.
export function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

/** The request's JSON object ({} when there is none or it isn't one); a body over `limit` characters drops the connection. */
export const readBody = (req, limit = 1e5) => new Promise((done) => {
  let s = '';
  req.on('data', (c) => { s += c; if (s.length > limit) req.destroy(); });
  req.on('end', () => {
    try {
      const body = JSON.parse(s || '{}');
      done(body && typeof body === 'object' ? body : {});
    } catch { done({}); }
  });
});
