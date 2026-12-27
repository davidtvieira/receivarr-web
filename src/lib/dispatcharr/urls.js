// Stream addresses. They are absolute on purpose: mpegts.js fetches inside a worker, which can't resolve relative URLs.

// deint: go through this server's ffmpeg deinterlacer (/tc/…, DEINTERLACE_SERVER) instead of straight to Dispatcharr.
export const streamUrl = (c, id, deint = false) => new URL(`${deint ? '/tc' : ''}/live/${encodeURIComponent(c.u)}/${encodeURIComponent(c.p)}/${id}.ts`, location.href).href;

// HLS: Dispatcharr picks the output format from the extension; .m3u8 answers with a redirect to a session playlist.
export const hlsUrl = (c, id) => new URL(`/live/${encodeURIComponent(c.u)}/${encodeURIComponent(c.p)}/${id}.m3u8`, location.href).href;

// Catch-up ("go back"): /timeshift/<user>/<pass>/<minutes>/<UTC start YYYY-MM-DD:HH-MM>/<id>.ts
export function replayUrl(c, id, prog, deint = false) {
  const minutes = Math.max(1, Math.ceil((prog.e - prog.s) / 60000));
  const iso = new Date(prog.s).toISOString();   // 2026-11-26T17:30:00.000Z
  const start = `${iso.slice(0, 10)}:${iso.slice(11, 13)}-${iso.slice(14, 16)}`;
  return new URL(`${deint ? '/tc' : ''}/timeshift/${encodeURIComponent(c.u)}/${encodeURIComponent(c.p)}/${minutes}/${start}/${id}.ts`, location.href).href;
}
