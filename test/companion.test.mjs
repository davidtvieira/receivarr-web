// The web server with the companion beside Dispatcharr: only its extras go there.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dispatcharr, listen } from './fake.mjs';

let back, companion, web;
before(async () => {
  back = await listen(dispatcharr);
  companion = await listen((req, res) => {
    const send = (body) => res.end(JSON.stringify(body));
    if (req.url === '/config.json') return send({ recordings: true, maxRecordings: 1, thumbnails: true });
    if (req.url === '/thumbnail?u=http%3A%2F%2Fp%2F1.jpg') return res.end('PIC');
    if (req.url === '/refresh' && req.method === 'POST') { res.statusCode = 202; return send({}); }
    if (req.url === '/session') return send({ token: 'theirs' });
    if (req.url === '/profile') return send({ profile: { favs: ['1'] } });
    if (req.url === '/rec/storage') return send({ used: 5, limit: 9 });
    if (req.url === '/rec/series') return send([]);
    if (req.url === '/rec/list') return send([{ id: 1, from: req.headers.authorization }]);
    res.statusCode = 404;
    return res.end();
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
  Object.assign(process.env, { DISPATCHARR_URL: back.url, COMPANION_URL: companion.url, WEB_DIR: dir, DATA_DIR: dir, LOG_REQUESTS: 'false' });
  web = await listen((await import('../server/app.mjs')).handler);
});
after(() => { web.stop(); companion.stop(); back.stop(); });

test('asks the companion for its extras, with its own token', async () => {
  const config = await (await fetch(`${web.url}/config.json`)).json();
  assert.equal(config.companion, 'on');
  assert.equal(config.maxRecordings, 1);
  assert.equal(config.thumbnails, true);
  assert.equal(await (await fetch(`${web.url}/thumbnail?u=http%3A%2F%2Fp%2F1.jpg`)).text(), 'PIC');
  assert.equal((await fetch(`${web.url}/refresh`, { method: 'POST', body: '{}' })).status, 202);
  const s = await (await fetch(`${web.url}/session`, { method: 'POST', body: '{"u":"ana","p":"secret"}' })).json();
  assert.notEqual(s.token, 'theirs');
  const list = await (await fetch(`${web.url}/rec/list`, { headers: { authorization: `Bearer ${s.token}` } })).json();
  const all = await (await fetch(`${web.url}/recordings`, { headers: { authorization: `Bearer ${s.token}` } })).json();
  assert.deepEqual([all.list.length, all.storage, all.series], [1, { used: 5, limit: 9 }, []]);
  assert.equal(list[0].from, 'Bearer theirs');
  assert.deepEqual(await (await fetch(`${web.url}/profile`, { method: 'POST', body: '{}' })).json(), { profile: { favs: ['1'] } });
});

test('while the companion is away the browser is not sent to the guide\'s site', async () => {
  companion.stop();
  const config = await (await fetch(`${web.url}/config.json`)).json();
  assert.deepEqual([config.companion, config.thumbnails], ['down', true]);
  assert.equal(config.maxRecordings, 1);   // the limit it gave goes on counting
});
