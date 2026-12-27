// The browser's own player: Safari plays HLS itself, and it is the only kind AirPlay can hand on to a TV.

// Native HLS, with the browser's own audio and subtitle track lists. Returns a function that stops it.  (ctx: see usePlayback.js)
export function startNativeHls(ctx) {
  const { v, url } = ctx;
  const subtitles = () => [...(v.textTracks || [])].filter((t) => t.kind === 'subtitles' || t.kind === 'captions');
  const sync = () => ctx.setTracks({
    audio: [...(v.audioTracks || [])].map((t, i) => ({ id: i, label: t.label || t.language || 'Audio ' + (i + 1), active: t.enabled })),
    text: subtitles().map((t, i) => ({ id: i, label: t.label || t.language || 'Subtitles ' + (i + 1), active: t.mode === 'showing' })),
  });
  const offs = [];
  for (const list of [v.audioTracks, v.textTracks]) {
    for (const ev of ['addtrack', 'removetrack', 'change']) if (list) { list.addEventListener(ev, sync); offs.push(() => list.removeEventListener(ev, sync)); }
  }
  ctx.setTrackControls({
    audio: (i) => { [...v.audioTracks].forEach((t, j) => { t.enabled = j === i; }); sync(); },
    text: (i) => { subtitles().forEach((t, j) => { t.mode = j === i ? 'showing' : 'disabled'; }); sync(); },
  });
  v.src = url;
  v.play().catch(() => ctx.say('Press play to start.'));
  return () => offs.forEach((f) => f());
}

// Plain .ts handed straight to the <video>, for browsers without Media Source Extensions.
export function startNativeTs(ctx) {
  ctx.v.src = ctx.url;
  ctx.v.play().catch(() => {});
  ctx.setStatus({ kind: 'idle' });
  return () => {};
}
