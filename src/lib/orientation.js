// Screen orientation while the player (or the Multiview grid) is fullscreen. Android Chrome allows locking it, only in
// fullscreen; iPhone Safari has neither element fullscreen nor the lock, so there nothing here does anything.
// A lock asked for right after requestFullscreen() is sometimes refused while the switch to fullscreen is still going on,
// which left the phone in portrait now and then: lockTo() tries again a few times.
import { notify, notifyError } from './notify.js';
let lastError = '';

export const orientationLockable = () => typeof screen.orientation?.lock === 'function';
export const lastLockError = () => lastError;   // for debug mode: '' = the last lock worked
export const currentOrientation = () => screen.orientation?.type || (matchMedia('(orientation: landscape)').matches ? 'landscape' : 'portrait');
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** Turns the screen to 'landscape' or 'portrait' and keeps it there until unlock(). True if it worked. */
export async function lockTo(kind) {
  if (!orientationLockable()) { lastError = 'not supported by this browser'; return false; }
  for (let i = 0; i < 4; i++) {
    if (!document.fullscreenElement) { lastError = 'not fullscreen'; return false; }
    try { await screen.orientation.lock(kind); lastError = ''; return true; } catch (e) { lastError = `${e.name}: ${e.message}`; }
    await wait(200 * (i + 1));
  }
  console.warn('orientation lock failed:', lastError);
  return false;
}

/** The other way round from how the screen is now. */
export async function rotate() {
  const to = currentOrientation().startsWith('landscape') ? 'portrait' : 'landscape';
  if (await lockTo(to)) notify(to === 'landscape' ? 'Landscape' : 'Portrait');
  else { console.warn('rotate', lastError); notifyError('Couldn’t rotate the screen'); }
}

export function unlock() { try { screen.orientation?.unlock?.(); } catch { /* ignore */ } }
