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
    DISPATCHARR_URL: back.url, COMPANION_URL: '', WEB_DIR: dir, DATA_DIR: path.join(dir, 'data'),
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
  // Dispatcharr's own password is not the XC one: it signs nobody in, and is not tried there.
  const before = logins.count;
  assert.deepEqual(await (await post('/session', { u: 'bia', p: 'another' })).json(), { token: null, retry: false, mismatch: false });
  assert.equal(logins.count, before);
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
  // Nor over and over when they do: the 3 a minute are everybody's.
  const j = await (await post('/session', { ...bia, check: true })).json();
  assert.deepEqual([j.token, j.retry], [null, true]);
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

test('the browser keeps a pass, which works wherever the password would', async () => {
  const { p } = await (await post('/seal', { p: 'secret' })).json();
  assert.match(p, /^s1\.[\w-]+$/);
  assert.doesNotMatch(Buffer.from(p.slice(3), 'base64url').toString('latin1'), /secret/);
  assert.notEqual((await (await post('/seal', { p: 'secret' })).json()).p, p);   // so it can't be used to test guesses
  assert.equal((await (await post('/seal', { p })).json()).p, p);
  assert.equal(await (await get(`/live/ana/${p}/1.ts`)).text(), 'TS');
  assert.equal((await get(`/tc/live/ana/${p}/1.ts`)).status, 503);
  assert.ok((await (await post('/session', { u: 'ana', p })).json()).token);
  // Dispatcharr repeats the password in what it says of the account: not to the browser.
  for (const q of ['', '&action=x', '&action=get_live_streams&action=x']) {
    const text = await (await get(`/player_api.php?username=ana&password=${p}${q}`)).text();
    assert.equal(JSON.parse(text).user_info.auth, 1);
    assert.doesNotMatch(text, /secret/);
  }
  assert.equal((await (await get(`/player_api.php?username=ana&password=${p}&action=get_live_streams`)).json()).length, 2);
  // Not one of this server's: refused here, without asking Dispatcharr.
  const bad = p.slice(0, -2) + (p.endsWith('AA') ? 'BB' : 'AA');
  for (const route of [`/live/ana/${bad}/1.ts`, `/player_api.php?username=ana&password=${bad}`]) assert.equal((await get(route)).status, 401);
  assert.deepEqual(await (await post('/session', { u: 'ana', p: bad })).json(), { token: null, retry: false, signedOut: true });
});

test('the key for passes is kept, for this user only', () => {
  const file = path.join(process.env.DATA_DIR, 'key');
  assert.equal(Buffer.from(fs.readFileSync(file, 'utf8'), 'base64').length, 32);
  assert.equal(fs.statSync(file).mode & 0o077, 0);
});

test('the page runs only its own scripts, and nothing of Dispatcharr\'s runs as it', async () => {
  const page = await get('/');
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'( https:\/\/www\.gstatic\.com)?;/);
  assert.equal(page.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  assert.match((await get('/api/drawing')).headers.get('content-security-policy'), /sandbox/);
});

test('a "come back at" is read as seconds or as a date', async () => {
  const { comeBackAt } = await import('../server/dispatcharr.mjs');
  const wait = (h) => Math.round((comeBackAt(h) - Date.now()) / 1000);
  assert.equal(wait('45'), 45);
  assert.ok(Math.abs(wait(new Date(Date.now() + 90e3).toUTCString()) - 90) <= 1);
  assert.deepEqual([wait(null), wait('later')], [20, 20]);
});

test('a request that ends early is let go', async () => {
  const { readBody } = await import('../server/respond.mjs');
  const { PassThrough } = await import('node:stream');
  for (const end of [(r) => r.destroy(), (r) => r.write('x'.repeat(200))]) {
    const req = new PassThrough(), read = readBody(req, 100);
    end(req);
    assert.deepEqual(await read, {});
  }
});

test('a recording without readable times is not called scheduled', async () => {
  const { shape } = await import('../server/recordings/shape.mjs');
  assert.equal(shape({ id: 1, start_time: 'soon', end_time: null }).status, 'unknown');
});

// Last: from here on this address is held up.
test('after many wrong passwords nobody can go on guessing, and who was right before still gets in', async () => {
  const list = (u, p) => get(`/player_api.php?username=${u}&password=${p}`);
  for (let i = 0; i < 10; i++) assert.equal((await list('bob', 'guess' + i)).status, 401);
  assert.equal((await list('bob', 'secret')).status, 429);
  for (let i = 0; i < 10; i++) await post('/session', { u: 'u' + i, p: 'guess' });
  assert.match((await (await list('new', 'secret')).json()).error, /Too many/);
  assert.equal((await list('ana', 'secret')).status, 200);
  assert.ok((await (await post('/session', { u: 'ana', p: 'secret' })).json()).token);
});

test('Dispatcharr is told what the viewer chose, else that it is Receivarr', async () => {
  const said = async (cookie) => (await fetch(web.url + '/api/agent', { headers: { cookie } })).json();
  assert.match(await said(''), /^Receivarr\/\d/);
  assert.equal(await said('x=1; agent=My%20player'), 'My player');
  assert.equal((await (await get('/config.json')).json()).agent, true);
});
