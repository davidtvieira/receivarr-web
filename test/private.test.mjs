// Simple mode as it comes: whoever can open the page must not reach the home network through this server.
import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listen } from './fake.mjs';

let router, web;
const hits = [];
before(async () => {
  router = await listen((req, res) => { hits.push(req.url); res.end('<tv>ROUTER</tv>'); });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-private-'));
  Object.assign(process.env, { DISPATCHARR_URL: '', COMPANION_URL: '', WEB_DIR: dir, DATA_DIR: path.join(dir, 'data'), LOG_REQUESTS: 'false', PRIVATE_SOURCES: '' });
  web = await listen((await import('../server/app.mjs')).handler);
});
after(() => { web.stop(); router.stop(); });

const pack = (m3u, xmltv = '') => encodeURIComponent('m3u:' + Buffer.from(JSON.stringify({ m3u, xmltv })).toString('base64url'));

test('no address of the home network is opened, by number or by a public name that leads there', async () => {
  mock.method(dns, 'lookup', (name, options, done) => (name === '127.0.0.1' ? done(null, options.all ? [{ address: name, family: 4 }] : name, 4) : done(null, [{ address: '127.0.0.1', family: 4 }])));
  const { port } = new URL(router.url);
  for (const host of ['127.0.0.1', 'localhost', 'guide.example.com', '2130706433', '[::ffff:7f00:1]']) {
    const r = await fetch(`${web.url}/xmltv.php?username=a&password=${pack('http://x.example.com/l.m3u', `http://${host}:${port}/`)}`);
    assert.equal(r.status, 502, host);
    assert.match(await r.text(), /private network/, host);
  }
  const list = await (await fetch(`${web.url}/player_api.php?username=a&password=${pack(router.url + '/list.m3u')}`)).json();
  assert.equal(list.user_info.auth, 0);
  assert.deepEqual(hits, []);
});

test('which addresses are private', async () => {
  const { isPrivate } = await import('../server/outside.mjs');
  for (const ip of ['10.0.0.1', '100.100.1.1', '169.254.169.254', '192.168.1.1', 'fd00::1', '::1', '::ffff:10.0.0.1']) assert.equal(isPrivate(ip), true, ip);
  for (const ip of ['1.1.1.1', '100.128.0.1', '2606:4700:4700::1111']) assert.equal(isPrivate(ip), false, ip);
});
