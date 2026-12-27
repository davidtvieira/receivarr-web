// The web server playing from an M3U playlist: no Dispatcharr, no companion.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { listen } from './fake.mjs';

let provider, web, base;
const hits = [];

before(async () => {
  provider = await listen((req, res) => {
    hits.push(req.url);
    if (req.url === '/list.m3u') {
      res.end(`#EXTM3U url-tvg="${base}/guide.xml"
#EXTINF:-1 tvg-id="one.pt" tvg-logo="${base}/one.png" tvg-chno="5" group-title="News",One
${base}/s/one.ts
#EXTINF:-1 tvg-id="two.pt" group-title="Sport",Two, the second
${base}/s/two.m3u8
#EXTINF:-1,No group
${base}/s/three.ts
`);
    } else if (req.url.startsWith('/get.php?')) res.end(`#EXTM3U\n#EXTINF:-1,A\n${base}/s/one.ts\n`);
    else if (req.url.startsWith('/player_api.php?') && req.url.includes('get_live_streams')) res.end(JSON.stringify([{ stream_id: 'one', tv_archive: 1, tv_archive_duration: '3' }]));
    else if (req.url.startsWith('/timeshift/')) res.end('PAST ' + req.url);
    else if (req.url.startsWith('/player_api.php?')) res.end(JSON.stringify({ user_info: { max_connections: '2', active_cons: '1', exp_date: '1900000000', status: 'Active', password: 'secret' }, server_info: { timezone: 'Europe/Paris' } }));
    else if (req.url === '/guide.xml') res.end('<tv><programme channel="one.pt"/></tv>');
    else if (req.url === '/one.png') { res.setHeader('content-type', 'image/png'); res.end('PNG'); }
    else if (req.url === '/s/one.ts') { res.setHeader('content-type', 'video/mp2t'); res.end('TS-ONE'); }
    else if (req.url === '/s/two.m3u8') { res.setHeader('content-type', 'application/vnd.apple.mpegurl'); res.end('#EXTM3U\n#EXTINF:4,\nseg1.ts\n#EXT-X-ENDLIST\n'); }
    else if (req.url === '/s/seg1.ts') res.end('SEG');
    else { res.statusCode = 404; res.end(); }
  });
  base = provider.url;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-m3u-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<title>web</title>');
  Object.assign(process.env, {
    COMPANION_URL: 'http://127.0.0.1:1',
    WEB_DIR: dir, DATA_DIR: dir, LOG_REQUESTS: 'false',
  });
  web = await listen((await import('../server/app.mjs')).handler);
});
after(() => { web.stop(); provider.stop(); });

const get = (route) => fetch(web.url + route);
// What the sign-in screen sends: the playlist address, packed as the "password".
const pack = (m3u, xmltv = '') => 'm3u:' + Buffer.from(JSON.stringify({ m3u, xmltv })).toString('base64url');
const OPEN = () => pack(base + '/list.m3u');
const api = (action = '', user = 'ana', pass = OPEN()) => get(`/player_api.php?username=${user}&password=${encodeURIComponent(pass)}${action ? '&action=' + action : ''}`);

test('signs in with a playlist address, and says when it cannot be read', async () => {
  assert.equal((await (await api()).json()).user_info.auth, 1);
  assert.equal((await api('', 'ana', 'secret')).status, 401);   // not a playlist
  assert.equal((await api('', 'ana', pack('file:///etc/passwd'))).status, 401);   // web addresses only
  assert.equal((await get('/player_api.php')).status, 401);
  const gone = await (await api('', 'ana', pack(base + '/missing.m3u'))).json();
  assert.equal(gone.user_info.auth, 0);
  assert.match(gone.error, /could not be read/);
  const ask = (p) => fetch(web.url + '/session', { method: 'POST', body: JSON.stringify({ u: 'ana', p }) }).then((r) => r.json());
  assert.ok((await ask(OPEN())).token);
  assert.equal((await ask('secret')).token, null);
});

test('answers the channel list and groups the way Xtream does', async () => {
  const groups = await (await api('get_live_categories')).json();
  assert.deepEqual(groups.map((g) => g.category_name), ['News', 'Sport', 'Channels']);
  const rows = await (await api('get_live_streams')).json();
  assert.deepEqual(rows.map((r) => r.name), ['One', 'Two, the second', 'No group']);
  assert.equal(rows[0].num, 5);
  assert.equal(rows[0].epg_channel_id, 'one.pt');
  assert.equal(rows[0].category_id, '1');
  assert.match(rows[0].stream_icon, /^\/m3u\/logo\/\d+\?k=/);
  assert.equal(rows[1].stream_icon, '');
  assert.equal(new Set(rows.map((r) => r.stream_id)).size, 3);
  assert.deepEqual(await (await api('get_vod_categories')).json(), []);
});

test('the guide comes from the address the playlist names', async () => {
  assert.match(await (await get('/xmltv.php?username=ana&password=' + encodeURIComponent(OPEN()))).text(), /one\.pt/);
  assert.equal((await get('/xmltv.php?username=ana&password=x')).status, 401);
});

test('plays a channel, and its logo, through this address', async () => {
  const rows = await (await api('get_live_streams')).json();
  assert.equal(await (await get(`/live/ana/${encodeURIComponent(OPEN())}/${rows[0].stream_id}.ts`)).text(), 'TS-ONE');
  assert.equal((await get(`/live/ana/wrong/${rows[0].stream_id}.ts`)).status, 401);
  assert.equal((await get(`/live/ana/${encodeURIComponent(OPEN())}/1.ts`)).status, 404);
  const logo = await get(rows[0].stream_icon);
  assert.equal(await logo.text(), 'PNG');
  assert.match(logo.headers.get('cache-control'), /max-age/);
});

test('an HLS channel has its segments sent through this server, and only those', async () => {
  const rows = await (await api('get_live_streams')).json();
  const playlist = await (await get(`/live/ana/${encodeURIComponent(OPEN())}/${rows[1].stream_id}.m3u8`)).text();
  const segment = playlist.split('\n').find((l) => l.startsWith('/m3u/relay'));
  assert.ok(segment, playlist);
  assert.equal(await (await get(segment)).text(), 'SEG');
  assert.equal((await get('/m3u/relay?u=http%3A%2F%2F127.0.0.1%3A1%2Fx&s=bad')).status, 403);
  assert.equal((await get('/m3u/relay?u=' + encodeURIComponent(base + '/one.png'))).status, 403);
});

test('offers only playlists here, and a playlist session has no stream details', async () => {
  const config = await (await get('/config.json')).json();
  assert.deepEqual(config.sources, { dispatcharr: false, m3u: true });
  assert.equal((await api('', 'ana', 'xtream-password')).status, 401);   // no Xtream sign-in on this server
  const s = await (await fetch(web.url + '/session', { method: 'POST', body: JSON.stringify({ u: 'ana', p: OPEN() }) })).json();
  assert.equal((await fetch(web.url + '/stream-info?ch=1', { headers: { authorization: 'Bearer ' + s.token } })).status, 404);
  assert.deepEqual(await (await fetch(web.url + '/ip.json', { headers: { authorization: 'Bearer ' + s.token } })).json(), { ip: '' });
});

test('takes the stream limit from the provider when the link is an Xtream one', async () => {
  const link = pack(base + '/get.php?username=bo&password=secret&type=m3u_plus');
  const info = (await (await api('', 'bo', link)).json()).user_info;
  assert.equal(info.max_connections, '2');
  assert.equal(info.active_cons, '1');
  assert.equal(info.exp_date, '1900000000');
  assert.equal('password' in info, false);
  assert.equal((await (await api()).json()).user_info.max_connections, '0');   // any other playlist: not known
});

test('catch-up: the channels the provider archives, played on its own clock', async () => {
  const pass = pack(base + '/get.php?username=cy&password=secret');
  const [row] = await (await api('get_live_streams', 'cy', pass)).json();
  assert.equal(row.tv_archive, 1);
  assert.equal(row.tv_archive_duration, 3);
  const past = await get(`/timeshift/cy/${encodeURIComponent(pass)}/60/2026-07-01:10-30/${row.stream_id}.ts`);
  assert.equal(await past.text(), 'PAST /timeshift/cy/secret/60/2026-07-01:12-30/one.ts');
  assert.equal((await get(`/timeshift/cy/nope/60/2026-07-01:10-30/${row.stream_id}.ts`)).status, 401);
  const plain = await (await api('get_live_streams')).json();
  assert.equal(plain[0].tv_archive, 0);
});
