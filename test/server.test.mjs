// The web server with only Dispatcharr behind it (no companion).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { dispatcharr, listen, logins, changed } from './fake.mjs';

let back, web;
before(async () => {
  back = await listen(dispatcharr);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<title>web</title>');
  Object.assign(process.env, {
    DISPATCHARR_URL: back.url, COMPANION_URL: '', WEB_DIR: dir, DATA_DIR: dir,
    DEINTERLACE_SERVER: 'true', GPU_DEVICE: path.join(dir, 'no-gpu'), LOG_REQUESTS: 'false',
  });
  web = await listen((await import('../server/app.mjs')).handler);
});
after(() => { web.stop(); back.stop(); });

const get = (route, token) => fetch(web.url + route, { headers: token ? { authorization: `Bearer ${token}` } : {} });
const post = (route, body) => fetch(web.url + route, { method: 'POST', body: JSON.stringify(body) });

test('the app, its pages and Dispatcharr behind one address', async () => {
  assert.equal(await (await get('/')).text(), '<title>web</title>');
  assert.equal(await (await get('/guide')).text(), '<title>web</title>');
  assert.equal(await (await get('/live/ana/secret/1.ts')).text(), 'TS');
  assert.equal((await get('/..%2f..%2fetc%2fpasswd')).status, 403);
  const config = await (await get('/config.json')).json();
  assert.deepEqual(config.sources, { dispatcharr: true, m3u: false });   // DISPATCHARR_URL is set: Dispatcharr's sign-in only
  assert.equal(config.companion, 'none');
  assert.equal(config.serverDeint, true);
  assert.deepEqual(await (await get('/about.json')).json(), { dispatcharr: '0.35.2', supported: '0.35.x' });
});

test('signs in, and lists recordings as Dispatcharr allows them', async () => {
  const s = await (await post('/session', { u: 'ana', p: 'secret' })).json();
  assert.equal(s.dvr, 'manage');
  const { list, storage } = await (await get('/recordings', s.token)).json();
  assert.deepEqual(list.map((r) => [r.title, r.mine]), [['Theirs', false], ['Mine', true]]);
  assert.deepEqual(storage, { used: null, limit: 0 });
  assert.equal((await get('/recordings')).status, 401);
});

test('an XC password that is not the Dispatcharr one is told apart from a wrong one', async () => {
  assert.deepEqual(await (await post('/session', { u: 'bia', p: 'secret' })).json(), { token: null, retry: false, mismatch: true });
  assert.deepEqual(await (await post('/session', { u: 'bia', p: 'nope' })).json(), { token: null, retry: false, mismatch: false });
  assert.equal((await (await post('/session', { u: 'bia', p: 'another' })).json()).mismatch, undefined);
});

test('a refused password is asked about only when the viewer does something', async () => {
  const { api } = await import('../server/dispatcharr.mjs');
  const bia = { u: 'bia', p: 'secret' };
  await post('/session', bia);
  const before = logins.count;
  for (let i = 0; i < 3; i++) assert.equal(await api(bia, '/api/accounts/users/me/'), null);
  await post('/session', bia);
  assert.equal(logins.count, before);
  await post('/session', { ...bia, check: true });
  assert.equal(logins.count, before + 1);
});

test('a password changed in Dispatcharr is noticed on Refresh, and opening the page never logs in again', async () => {
  const open = async (check) => (await post('/session', { u: 'eva', p: 'secret', check })).json();
  assert.ok((await open(true)).token);
  const before = logins.count;
  changed.set('eva', 'new');
  assert.ok((await open()).token);
  assert.equal(logins.count, before);
  for (const check of [true, false]) {   // then the page opened again still knows
    const j = await open(check);
    assert.deepEqual([j.token, j.mismatch, j.retry], [null, true, false]);
    assert.equal(logins.count, before + 1);
  }
  changed.delete('eva');
  assert.ok((await open(true)).token);
});

test('a bad request is answered and the server stays up', async () => {
  const raw = (path) => new Promise((done, fail) => http.request(web.url, { path }, (r) => { r.resume(); done(r.statusCode); }).on('error', fail).end());
  assert.equal(await raw('//'), 400);
  const r = await fetch(web.url + '/session', { method: 'POST', body: 'null' });
  assert.deepEqual(await r.json(), { token: null, retry: false });
  assert.equal((await get('/')).status, 200);
});

test('has nothing of the companion\'s', async () => {
  assert.equal((await post('/profile', { u: 'ana', p: 'secret' })).status, 404);
});

test('server deinterlacing needs a real login, then a GPU', async () => {
  assert.equal((await get('/tc/live/eve/wrong/1.ts')).status, 401);
  assert.equal((await get('/tc/live/ana/secret/1.ts')).status, 503);
  await post('/stream-close?vpid=late');
  assert.equal((await get('/tc/live/ana/secret/1.ts?vpid=late')).status, 410);
});
