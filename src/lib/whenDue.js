// Runs `run` once at time `at`, but never while the page is out of sight: then as soon as it is looked at again.
// Returns a function that cancels it.
export function whenDue(at, run) {
  let done = false;
  const stop = () => { done = true; clearTimeout(timer); document.removeEventListener('visibilitychange', check); };
  const check = () => { if (!done && !document.hidden && Date.now() >= at) { stop(); run(); } };
  const timer = setTimeout(check, Math.max(1000, at - Date.now()));
  document.addEventListener('visibilitychange', check);
  return stop;
}
