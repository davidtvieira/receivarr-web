// Every setting of the web server, read once, from the environment or .env. Each is described in .env.example.
import './env.mjs';
import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const env = (name, fallback) => process.env[name] || fallback;
const number = (name, fallback) => (Number.isFinite(+process.env[name]) && process.env[name] !== '' ? +process.env[name] : fallback);
const bool = (name, fallback) => !/^(false|0|no|off)$/i.test(env(name, String(fallback)));

export const PORT = number('PORT', 8080);
/** With DISPATCHARR_URL set, this server is for that Dispatcharr and viewers sign in to it. Without it, viewers add their own
 *  source on the sign-in screen: a provider's Xtream Codes login (server, name, password) or an M3U link. */
export const XTREAM = !!process.env.DISPATCHARR_URL;
export const PLAYLISTS = !XTREAM;
/** Dispatcharr: channels, guide, streams, logos, recordings and every viewer's sign-in. */
export const DISPATCHARR = new URL(env('DISPATCHARR_URL', 'http://127.0.0.1:9191'));
/** receivarr-companion, optional: each viewer's own recordings list and limits, synced settings. */
export const COMPANION = process.env.COMPANION_URL ? new URL(process.env.COMPANION_URL) : null;
/** The built web app. */
export const WEB_DIR = path.resolve(env('WEB_DIR', path.join(HERE, '..', 'dist')));
/** The key that opens the browsers' passes (pass.mjs), and recordings being converted for a browser. Nothing else is written. */
export const DATA_DIR = path.resolve(env('DATA_DIR', path.join(os.tmpdir(), 'receivarr-web')));
/** The Dispatcharr releases this build is made for. */
const about = JSON.parse(readFileSync(path.join(HERE, '..', 'package.json'), 'utf8'));
export const SUPPORTED_DISPATCHARR = about.dispatcharr || '';
export const VERSION = about.version;
/** Sent to Dispatcharr on proxied requests; empty: the browser's own. */
export const USER_AGENT = env('USER_AGENT', '');
/** Simple mode: may a viewer's playlist, guide or channels be on this machine's own network? */
export const PRIVATE_SOURCES = bool('PRIVATE_SOURCES', false);
/** Other sites that may show this app inside a page of theirs, such as a home dashboard: addresses, separated by spaces. */
export const FRAME_ANCESTORS = env('FRAME_ANCESTORS', '').replace(/[;,\r\n]/g, ' ').trim();
export const LOG = bool('LOG_REQUESTS', true);
export const DEBUG = bool('DEBUG', false);
/** Seconds the browser keeps channel logos (Dispatcharr says "never cache"). */
export const LOGO_MAX_AGE = Math.round(number('LOGO_CACHE_DAYS', 7) * 86400);
export const RECORDINGS = bool('RECORDINGS', true);

// Server deinterlacing, for browsers (the Android apps deinterlace themselves). true: every channel goes through ffmpeg
// here, one shared ffmpeg per channel; false: channels play as Dispatcharr sends them and each viewer picks Off or
// On this device. Needs the Intel GPU (pass /dev/dri/renderD128 to the container).
export const DEINTERLACE_SERVER = bool('DEINTERLACE_SERVER', false);
export const GPU_DEVICE = env('GPU_DEVICE', '/dev/dri/renderD128');
/** Most channels converted at once (each takes about 10% of one core on the GPU). */
export const DEINT_MAX = Math.max(1, Math.round(number('DEINT_MAX', 4)));
/** Deinterlacing and recordings in a browser. */
export const FFMPEG = env('FFMPEG', 'ffmpeg');

// Casting: the TV pulls the stream itself, so it needs this app's address on its network. Empty: found from the network card.
export const CAST = bool('CAST', true);
function lanAddress() {
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/^(lo|docker|br-|veth|virbr|tailscale|tun|tap|wg|zt)/i.test(name)) continue;
    const a = (list || []).find((x) => x.family === 'IPv4' && !x.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address));
    if (a) return `http://${a.address}:${PORT}`;
  }
  return '';
}

/** What the browser reads at start-up (no secrets). */
export const CLIENT_CONFIG = {
  epg: { enabled: bool('EPG_ENABLED', true), ttlHours: number('EPG_TTL_HOURS', 2) },
  debug: DEBUG,
  recordings: RECORDINGS,
  maxRecordings: 0,
  cast: { enabled: CAST, baseUrl: env('CAST_BASE_URL', lanAddress()).replace(/\/+$/, '') },
  player: { format: /^hls$/i.test(env('PLAYER', 'mpegts')) ? 'hls' : 'mpegts', startBufferMs: Math.max(0, number('START_BUFFER_MS', 500)), rewindHours: Math.max(0.25, number('REWIND_HOURS', 6)) },
  sources: { dispatcharr: XTREAM, m3u: PLAYLISTS },
  agent: !USER_AGENT,   // whether each viewer chooses it
  catchup: bool('CATCHUP_ENABLED', true),
  guide: { pastHours: Math.max(1, number('GUIDE_PAST_HOURS', 12)), futureHours: Math.max(3, number('GUIDE_FUTURE_HOURS', 24)) },
  serverDeint: DEINTERLACE_SERVER,
  thumbnailStretch: bool('THUMBNAIL_STRETCH', true),
};
