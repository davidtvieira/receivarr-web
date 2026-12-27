/** Seconds into `replay` that a stream started again now should begin at, to go on from the picture reached: the running
 *  stream began `base` seconds in and has played `played`. Catch-up starts on whole minutes, so up to one is seen again. */
export function resumeAt(replay, base, played) {
  const at = replay.s + (base + played) * 1000;
  return Math.max(0, (Math.floor(at / 60000) * 60000 - replay.s) / 1000);
}
