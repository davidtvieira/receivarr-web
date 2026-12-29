// The browser tests' world: a small fake Dispatcharr with a few made-up channels and a guide around the present,
// and the real web server in front of it, serving the built app (npm run build first).
import { dispatcharr, listen } from '../test/fake.mjs';

const CHANNELS = ['News One', 'Sport Arena', 'Cinema Night'];
const CATEGORIES = [{ category_id: 1, category_name: 'News' }, { category_id: 2, category_name: 'Sport' }, { category_id: 3, category_name: 'Films' }];
const HOUR = 3600e3;
const stamp = (ms) => new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000';

// Hour-long programmes from three hours back to twelve ahead; the one on now on Sport Arena is the "Derby".
function guide() {
  const from = Math.floor(Date.now() / HOUR) * HOUR;
  const items = CHANNELS.flatMap((name, c) => Array.from({ length: 16 }, (_, i) => {
    const h = i - 3, title = name === 'Sport Arena' && h === 0 ? 'Cup Derby' : `${name} hour ${i + 1}`;
    return `<programme channel="c${c + 1}" start="${stamp(from + h * HOUR)}" stop="${stamp(from + (h + 1) * HOUR)}"><title>${title}</title><category>Football</category><desc>About ${title}</desc></programme>`;
  }));
  return `<?xml version="1.0" encoding="UTF-8"?><tv>${items.join('')}</tv>`;
}

const back = await listen((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (body, type = 'application/json') => { res.writeHead(200, { 'content-type': type }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
  if (url.pathname === '/xmltv.php') return send(guide(), 'application/xml');
  if (url.pathname !== '/player_api.php') return dispatcharr(req, res);
  const ok = ['ana', 'bia', 'gil'].includes(url.searchParams.get('username')) && url.searchParams.get('password') === 'secret';
  const action = url.searchParams.get('action');
  if (!ok) return send({ user_info: { auth: 0 } });
  if (action === 'get_live_categories') return send(CATEGORIES);
  if (action === 'get_live_streams') return send(CHANNELS.map((name, i) => ({ stream_id: i + 1, num: i + 1, name, category_id: i + 1, epg_channel_id: `c${i + 1}`, ...(name === 'Sport Arena' && { tv_archive: 1, tv_archive_duration: 2 }), stream_icon: '' })));
  return send({ user_info: { auth: 1, status: 'Active', username: 'ana', max_connections: '2', active_cons: '0' }, server_info: {} });
}, 4174);

// Everything that matters is set here, so a .env on this machine changes nothing.
Object.assign(process.env, {
  PORT: process.env.E2E_PORT || '4173', DISPATCHARR_URL: back.url, COMPANION_URL: '', CAST: 'false', LOG_REQUESTS: 'false',
  DEBUG: 'false', DEINTERLACE_SERVER: 'false', EPG_ENABLED: 'true', RECORDINGS: 'true',
});
await import('../server/server.mjs');
