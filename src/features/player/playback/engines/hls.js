// HLS through hls.js (loaded only when PLAYER=hls). Dispatcharr cuts the live stream into short TS segments.

/** Returns a function that stops it.  (ctx: see usePlayback.js) */
export function startHls(ctx) {
  const { v, url } = ctx;
  let hls = null, stopped = false;

  (async () => {
    const { default: Hls } = await import('hls.js');
    if (stopped || ctx.isDead()) return;
    if (!Hls.isSupported()) { v.src = url; v.play().catch(() => ctx.say('Press play to start.')); return; }   // no MSE: native HLS

    hls = new Hls({ enableWorker: true, liveSyncDurationCount: 3 });
    let recovered = false;
    hls.on(Hls.Events.ERROR, (_e, data) => {
      if (ctx.isDead()) return;
      console.warn('hls error', data.type, data.details, data.fatal);
      if (/codec|incompatible/i.test(data.details || '')) {
        ctx.unplayable(data.details);
        return;
      }
      if (!data.fatal) return;
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) { recovered = true; hls.recoverMediaError(); return; }
      ctx.retryOrFail('hls', data.details, data.type === Hls.ErrorTypes.MEDIA_ERROR);
    });

    // what the stream is: codecs, size, and its bitrate (bytes of a segment over its duration)
    hls.on(Hls.Events.FRAG_PARSING_INIT_SEGMENT, (_e, d) => {
      const t = d.tracks || {};
      ctx.setInfo((o) => ({ ...o, videoCodec: t.video?.codec || t.audiovideo?.codec || o?.videoCodec, audioCodec: t.audio?.codec || o?.audioCodec }));
    });
    hls.on(Hls.Events.FRAG_LOADED, (_e, d) => {
      const f = d.frag, bytes = d.payload?.byteLength || f.stats?.total;
      if (bytes && f.duration) ctx.setInfo((o) => ({ ...o, kbps: Math.round(bytes * 8 / f.duration / 1000) }));
    });
    v.addEventListener('loadedmetadata', () => ctx.setInfo((o) => ({ ...o, width: v.videoWidth, height: v.videoHeight })), { once: true });
    hls.on(Hls.Events.MANIFEST_PARSED, () => { v.play().catch(() => ctx.say('Press play to start.')); });

    // audio and subtitle tracks
    const sync = () => ctx.setTracks({
      audio: hls.audioTracks.map((t, i) => ({ id: i, label: t.name || t.lang || 'Audio ' + (i + 1), active: i === hls.audioTrack })),
      text: hls.subtitleTracks.map((t, i) => ({ id: i, label: t.name || t.lang || 'Subtitles ' + (i + 1), active: i === hls.subtitleTrack })),
    });
    for (const ev of [Hls.Events.AUDIO_TRACKS_UPDATED, Hls.Events.AUDIO_TRACK_SWITCHED, Hls.Events.SUBTITLE_TRACKS_UPDATED, Hls.Events.SUBTITLE_TRACK_SWITCH]) hls.on(ev, sync);
    ctx.setTrackControls({ audio: (i) => { hls.audioTrack = i; }, text: (i) => { hls.subtitleTrack = i; } });   // text: -1 = off

    hls.attachMedia(v);
    hls.loadSource(url);
  })();

  return () => { stopped = true; try { hls?.destroy(); } catch { /* already gone */ } };
}
