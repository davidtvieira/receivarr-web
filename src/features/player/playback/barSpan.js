/**
 * What the seek bar covers, as on the TV and phone. With catch-up and a guide: the programme at `pos`, start to end, so live
 * stands where the programme has got to. Without a programme to measure by: the last `windowMs`, with live at the far right.
 * `low`: the furthest back it can be dragged to.
 */
export function barSpan({ progs = [], archive, pos, live, windowMs }) {
  const prog = archive ? progs.find((p) => p.s <= pos && pos < p.e) : null;
  if (prog) return { from: prog.s, to: prog.e, low: Math.min(Math.max(prog.s, live - windowMs), pos), programme: true };
  const from = Math.min(live - windowMs, pos);
  return { from, to: live, low: from, programme: false };
}
