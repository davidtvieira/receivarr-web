// Which part answers which request. Dispatcharr is the backend; the companion, when set, adds its extras.
import os from 'node:os';
import { CLIENT_CONFIG, COMPANION, DEBUG, DEINT_MAX, DISPATCHARR, SUPPORTED_DISPATCHARR } from './config.mjs';
import { m3uRoute } from './m3u/index.mjs';
import { companionJson, toCompanion } from './companion.mjs';
import { publicIp } from './dispatcharr.mjs';
import { isPass, open, openAddress, seal } from './pass.mjs';
import { proxy, PROXIED } from './proxy.mjs';
import { recordings } from './recordings/index.mjs';
import { agentOf, chosenAgent, userAgent } from './outside.mjs';
import { json, readBody } from './respond.mjs';
import { startSession, userOf } from './session.mjs';
import { serveFile } from './static.mjs';
import { streamInfo } from './streaminfo.mjs';
import { closeStream } from './streams.mjs';
import { activeCount, gpuUsable, transcode, viewerCount } from './transcode.mjs';

let lastExtra = null; // what the companion last said of itself

/** The settings for the app; the recording limit comes from the companion. The page waits for this, so a companion that is
 *  slow to answer is not waited for long: the limits it last gave go on counting. */
async function config(res) {
  const said = await companionJson('/config.json', { wait: 1500 });
  const companion = !COMPANION ? 'none' : said ? 'on' : 'down'; // what Settings says is in use
  if (said) lastExtra = said;
  const extra = lastExtra;
  // The guide's pictures come from the companion; one that isn't answering may still have them.
  const thumbnails = { thumbnails: said ? said.thumbnails === true : !!COMPANION };
  json(res, 200, extra ? { ...CLIENT_CONFIG, ...thumbnails, companion, recordings: CLIENT_CONFIG.recordings && extra.recordings !== false, maxRecordings: extra.maxRecordings ?? 0 } : { ...CLIENT_CONFIG, ...thumbnails, companion });
}

/** Dispatcharr's version and the one this build is made for. */
async function about(res) {
  const v = await fetch(DISPATCHARR.origin + '/api/core/version/', { headers: { 'user-agent': userAgent() }, signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  json(res, 200, { dispatcharr: v.version || '', supported: SUPPORTED_DISPATCHARR });
}

async function ip(req, res) {
  const user = userOf(req);
  json(res, 200, user && !user.m3u ? await publicIp(user) : { ip: '' });
}

/** Debug mode: what the server is doing right now. */
function debug(res) {
  if (!DEBUG) return json(res, 404, {});
  return json(res, 200, {
    ffmpeg: activeCount(), ffmpegViewers: viewerCount(), ffmpegMax: DEINT_MAX, gpu: gpuUsable(),
    load: os.loadavg()[0], cpus: os.cpus().length, mem: Math.round((1 - os.freemem() / os.totalmem()) * 100),
  });
}

const ROUTES = {
  '/config.json': (req, res) => config(res),
  '/about.json': (req, res) => about(res),
  '/debug.json': (req, res) => debug(res),
  '/ip.json': ip,
  '/stream-info': streamInfo,
};
// Only with a companion: synced settings (without one they stay in the browser) and the guide's pictures.
const EXTRAS = { '/profile': true, '/thumbnail': true, '/refresh': true };

/** POST /seal {p}: the pass the browser keeps instead of the password (pass.mjs). Whether it is right is not said here. */
async function sealed(req, res) {
  const { p } = await readBody(req);
  if (typeof p !== 'string' || !p) return json(res, 400, { error: 'No password' });
  return json(res, 200, { p: isPass(p) && open(p) !== null ? p : seal(p) });
}

/** The companion gets the password itself: it can't open a pass. */
async function withLogin(req, res) {
  const body = await readBody(req, 1e6);
  if (isPass(body.p)) body.p = open(body.p);
  return toCompanion(req, res, { body: JSON.stringify(body) });
}

/** Every request. A failing one is answered, never taking the server down. */
export function handler(req, res) {
  const fail = (e) => {
    console.error(`${req.method} failed: ${e.stack || e}`);   // not the address: it can hold a password
    if (!res.headersSent) json(res, 500, { error: 'Something went wrong' });
    else res.destroy();
  };
  if (!URL.canParse(req.url, 'http://x')) return json(res, 400, { error: 'Bad address' });
  try {
    if (!openAddress(req)) return json(res, 401, { error: 'Not signed in' });   // sealed by another server, or with an old key
    chosenAgent.run(agentOf(req), () => dispatch(req, res)?.catch?.(fail));
  } catch (e) {
    fail(e);
  }
}

function dispatch(req, res) {
  const route = req.url.split('?')[0];
  if (m3uRoute(req, res)) return;
  if (route === '/stream-info' && userOf(req)?.m3u) return json(res, 404, {});   // a playlist has no stream details
  if (Object.hasOwn(ROUTES, route)) return ROUTES[route](req, res);
  if (route === '/session') return req.method === 'POST' ? startSession(req, res) : json(res, 405, {});
  if (route === '/seal') return req.method === 'POST' ? sealed(req, res) : json(res, 405, {});
  if (route === '/stream-close') {
    closeStream(new URL(req.url, 'http://x').searchParams.get('vpid'));
    res.writeHead(204, { 'cache-control': 'no-store' });
    return res.end();
  }
  if (Object.hasOwn(EXTRAS, route)) return !COMPANION ? json(res, 404, {}) : req.method === 'POST' ? withLogin(req, res) : toCompanion(req, res);
  if (route === '/recordings' || req.url.startsWith('/rec/')) return recordings(req, res);
  if (req.url.startsWith('/tc/')) return transcode(req, res);
  return PROXIED.test(req.url) ? proxy(req, res) : serveFile(req, res);
}
