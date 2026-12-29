/**
 * What the seek bar covers, as on the TV and phone. With a guide: the programme at `pos`, start to end, so live stands where the
 * programme has got to. Without a programme to measure by: the last `windowMs`, with live at the far right.
 * `low`: the furthest back it can be dragged to, `reachMs` before live (what the browser holds by now); without it, all of the window.
 */
export function barSpan({ progs = [], pos, live, windowMs, reachMs = windowMs }) {
  const prog = progs.find((p) => p.s <= pos && pos < p.e);
  if (prog) return { from: prog.s, to: prog.e, low: Math.min(Math.max(prog.s, live - reachMs), pos), programme: true };
  const from = Math.min(live - windowMs, pos);
  return { from, to: live, low: Math.max(from, Math.min(live - reachMs, pos)), programme: false };
}
