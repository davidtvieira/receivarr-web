// The web server playing from an M3U playlist: no Dispatcharr, no companion.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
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
    else if (req.url === '/page.m3u') res.end(`#EXTM3U url-tvg="${base}/page.html"\n#EXTINF:-1 tvg-logo="${base}/page.html",Page\n${base}/s/one.ts\n#EXTINF:-1,File\nfile:///etc/hls.m3u8\n`);
    else if (req.url === '/page.html') { res.setHeader('content-type', 'text/html'); res.end('<script>1</script>'); }
    else if (req.url === '/agent.m3u') res.end(`#EXTM3U\n#EXTINF:-1,Agent\n${base}/s/agent.m3u8\n`);
    else if (req.url === '/s/agent.m3u8') { res.setHeader('content-type', 'application/vnd.apple.mpegurl'); res.end(`#EXTM3U\n#${req.headers['user-agent']}\nagent.ts\n`); }
    else if (req.url === '/s/agent.ts') res.end(req.headers['user-agent']);
    else if (req.url === '/bomb.m3u') res.end(gzipSync(Buffer.alloc(60e6)));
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
    WEB_DIR: dir, DATA_DIR: path.join(dir, 'data'), LOG_REQUESTS: 'false', PRIVATE_SOURCES: 'true',   // the provider is on this machine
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
  assert.match(logo.headers.get('content-security-policy'), /sandbox/);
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

test('nothing from outside runs as this app\'s, and no file of this machine is a channel', async () => {
  const pass = pack(base + '/page.m3u');
  const rows = await (await api('get_live_streams', 'ana', pass)).json();
  assert.deepEqual(rows.map((r) => r.name), ['Page']);
  const logo = await get(rows[0].stream_icon);
  assert.equal(logo.headers.get('content-type'), 'application/octet-stream');
  assert.equal(logo.headers.get('x-content-type-options'), 'nosniff');
  const page = await get('/xmltv.php?username=ana&password=' + encodeURIComponent(pass));
  assert.equal(page.status, 502);   // a web page is no guide
  assert.doesNotMatch(await page.text(), /script/);
  const guide = await get('/xmltv.php?username=ana&password=' + encodeURIComponent(OPEN()));
  assert.match(guide.headers.get('content-type'), /^text\/plain/);
  assert.equal(guide.headers.get('x-content-type-options'), 'nosniff');
});

test('a small file that unpacks to a huge one is given up on', async () => {
  const j = await (await api('', 'ana', pack(base + '/bomb.m3u'))).json();
  assert.match(j.error, /too large/);
});

test('the browser gets addresses with a pass, never the playlist\'s own', async () => {
  const { p } = await (await fetch(web.url + '/seal', { method: 'POST', body: JSON.stringify({ p: OPEN() }) })).json();
  assert.match(p, /^s1\./);
  for (const given of [p, OPEN()]) {
    const [row] = await (await api('get_live_streams', 'ana', given)).json();
    assert.match(row.stream_icon, /\?k=s1\./);
    assert.equal(await (await get(row.stream_icon)).text(), 'PNG');
    assert.equal(await (await get(`/live/ana/${p}/${row.stream_id}.ts`)).text(), 'TS-ONE');
  }
});

test('a channel keeps its number when the playlist changes order, also one that shares its short number', async () => {
  const { parsePlaylist } = await import('../server/m3u/playlist.mjs');
  const first = new Map();   // two addresses with the same short number
  let pair;
  for (let i = 0; !pair; i++) {
    const url = `http://tv.example.com/${i}.ts`, n = createHash('sha1').update(url).digest('hex').slice(0, 7);
    if (first.has(n)) pair = [first.get(n), url]; else first.set(n, url);
  }
  const ids = (urls) => Object.fromEntries(parsePlaylist('#EXTM3U\n' + urls.map((u) => `#EXTINF:-1,A\n${u}`).join('\n')).channels.map((c) => [c.url, c.id]));
  assert.deepEqual(ids(pair), ids([...pair].reverse()));
  assert.equal(new Set(Object.values(ids(pair))).size, 2);
  assert.equal(parsePlaylist(`#EXTM3U\n#EXTINF:-1,A\n${pair[0]}\n#EXTINF:-1,B\n${pair[0]}`).channels.length, 2);
});

test('a playlist has a limited number of sessions, the oldest going first', async () => {
  const p = pack(base + '/list.m3u', base + '/guide.xml');
  const ask = async () => (await (await fetch(web.url + '/session', { method: 'POST', body: JSON.stringify({ u: 'ana', p }) })).json()).token;
  const tokens = [];
  for (let i = 0; i < 21; i++) tokens.push(await ask());
  const open = async (t) => (await fetch(web.url + '/recordings', { headers: { authorization: 'Bearer ' + t } })).status !== 401;
  assert.deepEqual([await open(tokens[0]), await open(tokens[1]), await open(tokens[20])], [false, true, true]);
});

test('the provider is told what the viewer chose, also by way of ffmpeg', async () => {
  const login = `username=ana&password=${encodeURIComponent(pack(base + '/agent.m3u'))}`;
  const [row] = await (await get(`/player_api.php?${login}&action=get_live_streams`)).json();
  const at = `/live/ana/${encodeURIComponent(pack(base + '/agent.m3u'))}/${row.stream_id}`;
  const ask = async (cookie) => (await fetch(web.url + at + '.m3u8', { headers: cookie ? { cookie } : {} })).text();
  assert.match(await ask(), /^#Receivarr\//m);
  const chosen = await ask('agent=' + encodeURIComponent('My player 1'));
  assert.match(chosen, /^#My player 1$/m);
  const segment = chosen.split('\n').find((l) => l.startsWith('/m3u/relay'));
  assert.equal(await (await get(segment)).text(), 'My player 1');   // no cookie here
  assert.match(await ask('agent=a%0Ab'), /^#Receivarr\//m);
});
