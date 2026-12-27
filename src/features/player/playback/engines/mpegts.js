import mpegts from 'mpegts.js';
import { config } from '../../../../lib/config.js';
import { getPref } from '../../../../lib/prefs.js';
import { keepSeconds } from '../localRewind.js';

const MPEGTS_CONFIG = {
  enableWorker: true,
  enableStashBuffer: true, stashInitialSize: 1024 * 1024,   // read ~1 MB ahead before feeding the decoder
  liveBufferLatencyChasing: false,                           // don't skip ahead to the live edge
  autoCleanupSourceBuffer: true, autoCleanupMaxBackwardDuration: 30, autoCleanupMinBackwardDuration: 15,
};

export const mpegtsSupported = () => mpegts.isSupported();

/**
 * Plays Dispatcharr's MPEG-TS stream (live, or a catch-up replay) through mpegts.js and Media Source Extensions.
 * mpegts.js plays the first audio track only, so there is no track list here.
 * Returns a function that stops it.  (ctx: see usePlayback.js)
 */
export function startMpegts(ctx) {
  const { v, url, replay } = ctx;
  const mp = mpegts.createPlayer({ type: 'mpegts', isLive: !replay, url }, MPEGTS_CONFIG);
  mp.attachMediaElement(v);
  mp.on(mpegts.Events.ERROR, (type, detail, info) => {
    if (ctx.isDead()) return;
    const d = `${detail}${info?.msg ? ': ' + info.msg : ''}${info?.code ? ' (code ' + info.code + ')' : ''}`;
    console.warn('mpegts error', type, d);
    if (/not supported in MediaSource/i.test(d)) return ctx.unplayable(d.replace(/^.*?: /, ''));   // codec this browser can't decode
    ctx.retryOrFail(type, d, type === mpegts.ErrorTypes.MEDIA_ERROR);   // a media error can be a decoder refusing the data (Chrome + MP2)
  });
  // A live stream never finishes: its end means the source stopped (Dispatcharr, or the server's ffmpeg failed).
  mp.on(mpegts.Events.LOADING_COMPLETE, () => { if (!replay && !ctx.isDead()) ctx.retryOrFail('NetworkError', 'live stream ended'); });
  mp.on(mpegts.Events.MEDIA_INFO, (m) => !ctx.isDead() && ctx.setInfo((o) => ({ ...o, ...m })));
  let average = 0;
  const rate = setInterval(() => {   // measured download speed of the stream, KB/s -> kbit/s
    const kbps = mp.statisticsInfo?.speed ? Math.round(mp.statisticsInfo.speed * 8) : 0;
    if (kbps) ctx.setInfo((o) => (o ? { ...o, kbps } : o));
    // Local rewind (Settings): how far back the buffer is kept. mpegts.js reads these from its settings as it goes.
    const want = getPref('localRewind'), settings = mp._player_engine?._config;
    if (replay || v.dataset.noKeep || !settings) return;
    if (!want) {   // off, also if it was just turned off: back to the usual short buffer, so what was kept is dropped
      settings.autoCleanupMinBackwardDuration = MPEGTS_CONFIG.autoCleanupMinBackwardDuration;
      settings.autoCleanupMaxBackwardDuration = MPEGTS_CONFIG.autoCleanupMaxBackwardDuration;
      return;
    }
    if (kbps) average = average ? average * 0.9 + kbps * 0.1 : kbps;
    const b = v.buffered, ahead = b.length ? b.end(b.length - 1) - v.currentTime : 0;
    const keep = keepSeconds(want, ahead, average);
    settings.autoCleanupMinBackwardDuration = keep;
    settings.autoCleanupMaxBackwardDuration = keep + 10;
  }, 2000);
  mp.load();
  // Wait until START_BUFFER_MS of video is buffered (or 8 s have passed), then start.
  const t0 = Date.now(), need = config.player.startBufferMs / 1000;
  const poll = setInterval(() => {
    const b = v.buffered, ahead = b.length ? b.end(b.length - 1) - v.currentTime : 0;
    if (ahead >= need || Date.now() - t0 > 8000) {
      clearInterval(poll);
      v.play().catch(() => ctx.say('Press play to start.'));
    }
  }, 250);
  return () => {
    clearInterval(rate); clearInterval(poll);
    try { mp.pause(); mp.unload(); mp.detachMediaElement(); mp.destroy(); } catch { /* already gone */ }
  };
}
