import { config } from '../../../lib/config.js';
import { xc } from '../../../lib/dispatcharr/session.js';
import { hlsUrl, replayUrl, streamUrl } from '../../../lib/dispatcharr/urls.js';
import { notifyError } from '../../../lib/notify.js';
import { resumeAt } from './replayPlace.js';
import { startHls } from './engines/hls.js';
import { mpegtsSupported, startMpegts } from './engines/mpegts.js';
import { startNativeHls, startNativeTs } from './engines/native.js';

/**
 * One running stream: the <video>, the engine feeding it (mpegts.js, hls.js or the browser), its retries and its watchdog.
 * usePlayback starts one per channel and stops it when the channel changes. What the page shows of it (status, info, tracks) goes
 * through `io`, the setters of whichever component currently shows it, so a session can change hands:
 */

// Ask the stream URL why it fails: its HTTP status and Dispatcharr's JSON error, if any. A GET (Dispatcharr answers HEAD
// without the reason), cut off as soon as the answer is in; it waits a few seconds when Dispatcharr is looking for a free slot.
async function probe(url) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
  const id = 'p' + Math.random().toString(36).slice(2);   // its own vpid, so the server hangs up on it too (see hangUp below)
  url = /[?&]vpid=/.test(url) ? url.replace(/([?&])vpid=[^&]*/, '$1vpid=' + id) : url;
  try {
    const r = await fetch(url, { signal: ac.signal, cache: 'no-store' });
    let error = '';
    if (!r.ok && /json/.test(r.headers.get('content-type') || '')) error = (await r.json().catch(() => ({}))).error || '';
    return { status: r.status, error };
  } finally {
    clearTimeout(t); ac.abort();
    if (url.includes('vpid=' + id)) navigator.sendBeacon?.('/stream-close?vpid=' + id);
  }
}

// The plain message when every stream slot is taken, or null when that is not the reason.
export function limitMessage({ status, error }) {
  const n = /\((\d+) concurrent/.exec(error)?.[1] || /\((\d+) at a time/.exec(error)?.[1];
  if (status === 429) return `Max concurrent streams reached: your account can watch ${n || 'a limited number of'} stream${n === '1' ? '' : 's'} at once. Stop another one and try again.`;
  if (status === 503 && /connection limit/i.test(error)) return 'Max concurrent streams reached: all of the provider’s connections are in use. Try again when one frees up.';
  return null;
}

const FREEZE_MS = 10000;
// Swapping channels: Dispatcharr takes a moment to free the slot of the stream just stopped, and at the account's limit it
// would refuse the new one. A stream starting within SWITCH_GAP_MS of another one stopping waits out the rest.
const SWITCH_GAP_MS = 3000;
let lastStopAt = 0;

/** A <video> made outside React (the player keeps it across channel changes). */
export function makeVideo(className) {
  const v = document.createElement('video');
  v.className = className;
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.setAttribute('x-webkit-airplay', 'allow');
  return v;
}


/**
 * Starts `channel` (live, or a catch-up `replay`) on `v`. io: { setStatus, setInfo, setTracks, setServerFull, started, tries, trackControls }
 * (the setters of the component showing it and three refs), base (a ref, { s }: how many seconds into `replay` the running stream begins). Returns the session: { v, channelId, stop(), ... }.
 */
export function startSession({ v, channel, replay, cred, deint, io }) {
  const S = {
    v, channelId: channel.id, user: cred.u, deint: !!deint, io, dead: false,
    last: { status: { kind: 'loading' }, info: null, tracks: { audio: [], text: [] }, serverFull: false },
  };
  const emit = {
    setStatus: (x) => { S.last.status = x; S.io.setStatus(x); },
    setInfo: (u) => { S.last.info = typeof u === 'function' ? u(S.last.info) : u; S.io.setInfo(S.last.info); },
    setTracks: (u) => { S.last.tracks = typeof u === 'function' ? u(S.last.tracks) : u; S.io.setTracks(S.last.tracks); },
    setServerFull: (x) => { S.last.serverFull = x; S.io.setServerFull(x); },
  };

  // Which engine: Safari plays HLS itself (AirPlay needs that); PLAYER=hls uses hls.js; otherwise mpegts.js. Replays always use mpegts.
  const native = config.cast.enabled && !!window.WebKitPlaybackTargetAvailabilityEvent && !replay;
  const hls = (config.player.format === 'hls' || native) && !replay;
  // viaServer: through /tc/ (DEINTERLACE_SERVER), unless the server has no room for another channel. Its output is MPEG-TS.
  let viaServer = !!deint, checked = false;
  emit.setServerFull(false);
  const urlNow = () => (replay ? replayUrl(cred, channel.id, { ...replay, s: replay.s + S.io.base.current.s * 1000 }, viaServer)
    : hls && !viaServer ? hlsUrl(cred, channel.id) : streamUrl(cred, channel.id, viaServer));
  // The server has no room for this channel, or its stream through the server failed: play it straight from Dispatcharr
  // and deinterlace it on this device, until the channel is started again. No retries through the server.
  const toDirect = (why = 'full') => {
    if (why === 'failed') console.warn(`${channel.name}: server deinterlacing failed, playing direct with on-device deinterlacing`);
    viaServer = false; emit.setServerFull(why);   // silently: server deinterlacing is not shown in the player (About says it is on)
    S.io.tries.current = 0; ctx.probed = false;
    start();
  };

  let dead = false, retry = null, stopEngine = null;
  S.io.started.current = false;
  // A replay that has to start again goes on from the picture reached (catch-up starts on whole minutes).
  const keepPlace = () => {
    if (!replay || !S.io.started.current || !(v.currentTime > 0)) return;
    S.io.base.current.s = resumeAt(replay, S.io.base.current.s, v.currentTime);
  };
  emit.setInfo(null); emit.setTracks({ audio: [], text: [] }); S.io.trackControls.current = null;
  const say = (text) => !dead && emit.setStatus({ kind: 'message', text });
  const work = (text) => !dead && emit.setStatus({ kind: 'loading', text });   // still trying: the spinner, with a short caption
  // The picture area says it all; the toast, only which channel and what.
  const failed = (text, short = 'can’t be played') => { if (dead) return; emit.setStatus({ kind: 'message', text, failed: true }); notifyError(`${channel.name}: ${short}`); };
  const fail = (type, detail) => {
    work('Checking the stream…');
    probe(ctx.url)
      .then((r) => (limitMessage(r) ? failed(limitMessage(r), 'no free stream') : failed(`This channel can’t be played (server answered ${r.status}${r.status === 403 ? ': this network is not allowed to stream' : r.status === 401 ? ': bad credentials' : r.error ? ': ' + r.error : ''}; player: ${type} / ${detail}).`)))
      .catch((e) => failed(`This channel can’t be played (${e.message}; player: ${type} / ${detail}).`));
  };

  // What an engine gets to work with.
  const ctx = {
    v, url: urlNow(), replay,
    isDead: () => dead,
    say, setStatus: emit.setStatus, setInfo: emit.setInfo, setTracks: emit.setTracks,
    setTrackControls: (c) => { S.io.trackControls.current = c; },
    unplayable: (detail) => {   // a codec this browser can't decode (HEVC, AC-3/E-AC-3, MP2…): retrying the same way never helps
      const text = 'This channel uses a video or audio format this browser can’t play (' + detail + ').';
      emit.setStatus({ kind: 'message', text });
      notifyError(`${channel.name}: format not supported`);
    },
    retryOrFail: (type, detail, decode = false) => {   // a hiccup: try again (up to 3 times, with growing pauses), then give up with a reason
      if (viaServer) { toDirect('failed'); return; }   // through the server: no retries there, this device takes over
      if (S.io.tries.current === 0 && !ctx.probed) {   // the first failure: if every stream slot is taken, say so now; retrying won't help
        ctx.probed = true; work('Checking the stream…');
        probe(ctx.url).then((r) => { if (dead) return; if (viaServer && r.status === 503) { toDirect(); return; } const m = limitMessage(r); if (m) failed(m, 'no free stream'); else ctx.retryOrFail(type, detail); }, () => !dead && ctx.retryOrFail(type, detail));
        return;
      }
      if (S.io.tries.current < 3) {
        work(`Reconnecting (${S.io.tries.current + 1}/3)…`);
        retry = setTimeout(() => { S.io.tries.current++; start(); }, 1000 * 2 ** S.io.tries.current);
      } else fail(type, detail);
    },
  };

  // Each .ts stream carries ?vpid=<id>; stopping it tells the server to hang up at once (server/streams.mjs), since
  // Tailscale serve does not pass a cancelled request on and Dispatcharr would go on counting this viewer.
  let vpid = '';
  const tagged = (url) => {
    if (!/\.ts(\?|$)/.test(url)) return url;   // HLS: short requests, nothing to hang up
    vpid = Math.random().toString(36).slice(2) + Date.now().toString(36);
    return url + (url.includes('?') ? '&' : '?') + 'vpid=' + vpid;
  };
  const hangUp = () => {
    if (!vpid) return;
    const q = '/stream-close?vpid=' + vpid; vpid = '';
    if (!navigator.sendBeacon?.(q)) fetch(q, { method: 'POST', keepalive: true }).catch(() => {});
  };
  addEventListener('pagehide', hangUp);
  const stopStream = () => {
    clearTimeout(retry);
    stopEngine?.(); stopEngine = null;
    hangUp();
    v.removeAttribute('src'); v.load();
  };
  const start = () => {
    keepPlace(); stopStream(); S.io.started.current = false;
    emit.setStatus({ kind: 'loading' });
    if (viaServer && !checked) {   // is there room on the server for this channel? (a HEAD starts nothing)
      checked = true;
      fetch(urlNow(), { method: 'HEAD', cache: 'no-store' }).then((r) => { if (dead) return; if (r.status === 503) toDirect(); else start(); }, () => !dead && start());
      return;
    }
    ctx.url = tagged(urlNow());
    if (native && !viaServer) stopEngine = startNativeHls(ctx);
    else if (hls && !viaServer) stopEngine = startHls(ctx);
    else if (!mpegtsSupported()) stopEngine = startNativeTs(ctx);
    else stopEngine = startMpegts(ctx);
  };

  // <video> events: only a stall after playback began counts as "buffering".
  const onPlaying = () => { S.io.started.current = true; S.io.tries.current = 0; emit.setStatus({ kind: 'playing' }); };
  const onWaiting = () => { if (S.io.started.current) emit.setStatus({ kind: 'buffering' }); };
  v.addEventListener('playing', onPlaying);
  v.addEventListener('waiting', onWaiting);

  S.io.tries.current = 0;
  const wait = SWITCH_GAP_MS - (Date.now() - lastStopAt);
  if (wait > 0) { emit.setStatus({ kind: 'loading' }); retry = setTimeout(start, wait); } else start();
  // Watchdog: playing (not paused) but the picture has not moved for FREEZE_MS: the stream stalled without saying so.
  let lastT = -1, still = 0;
  const watch = setInterval(() => {
    if (dead || !S.io.started.current || v.paused || v.ended) { still = 0; lastT = v.currentTime; return; }
    if (v.currentTime !== lastT) { lastT = v.currentTime; still = 0; return; }
    still += 2000;
    if (still >= FREEZE_MS) {
      still = 0;
      if (viaServer) { toDirect('failed'); return; }   // frozen through the server: this device takes over
      console.warn(`${channel.name}: picture frozen for ${FREEZE_MS / 1000} s, restarting the stream`); S.io.tries.current = 0; work('Reconnecting…'); start();
    }
  }, 2000);

  S.stop = () => {
    lastStopAt = Date.now();
    if (S.dead) return;
    S.dead = true; dead = true; 
    clearInterval(watch); keepPlace(); S.io.started.current = false; stopStream(); removeEventListener('pagehide', hangUp);
    v.removeEventListener('playing', onPlaying); v.removeEventListener('waiting', onWaiting);
  };
  // A component takes over showing this session: it gets the state so far, and every change from now on.
  return S;
}

// Before a channel opens: would Dispatcharr refuse it for the account's stream limit? Returns the limit message, or null
// (also when unsure). Dispatcharr decides, so its own counting rules apply (same channel twice = one stream, if set so);
// it refuses over the limit only while "Terminate on Limit Exceeded" is off in its User Limits settings. `replaced`: this
// start takes over a stream of this tab that stops first, so it is not checked.
export async function checkLimit(cred, channel, replaced = 0) {
  if (replaced) return null;
  try {   // quick answer first: under the limit (Dispatcharr's count, which only overcounts) there is nothing to ask the stream about
    const u = (await xc(cred, '')).user_info, max = +u?.max_connections || 0;
    if (max && (+u.active_cons || 0) < max) return null;
  } catch { /* fall through to asking the stream */ }
  const base = config.player.format === 'hls' ? hlsUrl(cred, channel.id) : streamUrl(cred, channel.id);
  try { return limitMessage(await probe(/\.ts(\?|$)/.test(base) ? base + '?vpid=check' : base)); } catch { return null; }
}
