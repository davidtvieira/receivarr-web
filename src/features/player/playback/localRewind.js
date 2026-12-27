// How much of a live stream to keep behind the picture for "local rewind", within what a browser's video buffer holds
// (about 150 MB in Chrome, less on phones): beyond that the download would stop, so at high bitrates it keeps less than asked.
const budget = () => (matchMedia('(pointer: coarse)').matches ? 60 : 120) * 1e6;

/** `want`, `ahead` in seconds, `kbps` the stream's rate (0: not yet known, taken as 8 Mbps). Never under 15 s. */
export function keepSeconds(want, ahead, kbps, bytes = budget()) {
  const fits = bytes * 8 / ((kbps || 8000) * 1000);
  return Math.max(15, Math.min(want, Math.floor(fits - ahead)));
}

/**
 * How far behind live the viewer is. A live stream always has some video waiting ahead of the picture (more just after
 * tuning in), so the buffer's end is not "live": while they watch along, what is ahead is the normal margin (`base`);
 * once they pause or jump back, anything beyond that margin is how far behind they are.
 * `s` the previous result (null at the start), then one look at the <video>: { time, end, paused }.
 */
export function trackLive(s, { time, end, paused }) {
  const ahead = Math.max(0, end - time);
  if (s && end < s.end - 5) s = null;   // the stream started again
  const left = !!s && (s.left || paused || time < s.time - 1.5);
  const base = left ? s.base : ahead;
  const lag = left ? Math.max(0, ahead - base) : 0;
  const back = left && (paused || lag >= 2);
  return { left: back, base: back ? base : ahead, lag: back ? lag : 0, time, end };
}

/** `to` moved inside the nearest buffered range: a jump into a gap would stall the player. `ranges`: [[start, end], …]. */
export function clampToBuffer(ranges, to) {
  let best = to, far = Infinity;
  for (const [a, b] of ranges) {
    const x = Math.min(Math.max(to, a + 0.5), Math.max(a + 0.5, b - 0.3)), d = Math.abs(x - to);
    if (d < far) { best = x; far = d; }
  }
  return best;
}

export const bufferedRanges = (v) => Array.from({ length: v.buffered.length }, (_, i) => [v.buffered.start(i), v.buffered.end(i)]);
