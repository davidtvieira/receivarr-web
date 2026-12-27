import { useSyncExternalStore } from 'react';
import { LS } from './storage.js';

// Parental lock, in this browser only: a 4-digit PIN (kept hashed) and the channels that need it. Playing a locked
// channel asks for the PIN once; it stays unlocked until the page is left. It stops casual use, no more: clearing the
// browser's data removes it.
let unlocked = new Set();
let allUnlocked = false;
let request = null;   // { channel, resolve }: the PIN being asked for
let state = null;
const listeners = new Set();
const snapshot = () => (state ||= { pin: LS.get('pin', null), locked: LS.get('locked', []), allUnlocked, request });
const changed = () => { state = null; listeners.forEach((f) => f()); };
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const useParental = () => useSyncExternalStore(subscribe, snapshot);

// Not crypto.subtle: it only exists on https, and this app is often opened over plain http on the home network.
const hash = (pin) => {
  let h = 0x811c9dc5;
  for (const c of 'receivarr:' + pin) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16);
};

/** True once [channel] may be played (at once unless it is locked), false when the viewer cancels. */
export function unlock(channel) {
  const { pin, locked } = snapshot();
  if (!pin || !locked.includes(channel.id) || allUnlocked || unlocked.has(channel.id)) return Promise.resolve(true);
  return ask(channel).then((ok) => { if (ok) unlocked.add(channel.id); return ok; });
}

/** Asks for the PIN (for a channel, or with none for changing the lock in Settings). True at once when none is set. */
export function ask(channel = null) {
  if (!snapshot().pin) return Promise.resolve(true);
  request?.resolve(false);
  return new Promise((resolve) => { request = { channel, resolve }; changed(); });
}
const answer = (ok) => { const r = request; request = null; changed(); r?.resolve(ok); };
/** True, closing the prompt, when [pin] is right. */
export function submitPin(pin) {
  if (hash(pin) !== snapshot().pin) return false;
  answer(true);
  return true;
}
export const cancelPin = () => answer(false);

export function setPin(pin) {
  if (pin) LS.set('pin', hash(pin)); else { LS.del('pin'); LS.del('locked'); }
  unlocked = new Set();
  changed();
}
export function setLocked(id, on) {
  const rest = snapshot().locked.filter((x) => x !== id);
  LS.set('locked', on ? [...rest, id] : rest);
  unlocked.delete(id);
  changed();
}
/** Every locked channel plays without the PIN until the page is left (or relock). */
export function setAllUnlocked(on) {
  allUnlocked = on;
  if (!on) unlocked = new Set();
  changed();
}
