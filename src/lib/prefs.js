import { useSyncExternalStore } from 'react';
import { LS } from './storage.js';

// This browser's choices that the player and Settings share: a change shows everywhere at once.
export const REWIND_STEPS = [5, 10, 30, 60, 300];   // seconds, as in the Android apps
export const REFRESH_HOURS = [0, 1, 2, 6, 12, 24];  // 0: the server's EPG_TTL_HOURS
export const LOCAL_REWIND = [0, 60, 120, 300];   // seconds of live TV kept in this browser to go back to; 0: off
const DEFAULTS = { rewindStep: 5, refreshHours: 0, localRewind: 0, stretch: true, animations: true, agent: 'receivarr', agentCustom: '' };
const listeners = new Set();
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };

export const getPref = (k) => LS.get(k, DEFAULTS[k]);
export const setPref = (k, v) => { LS.set(k, v); if (k === 'animations') applyAnimations(); listeners.forEach((f) => f()); };
export const usePref = (k) => useSyncExternalStore(subscribe, () => getPref(k));
export const stepLabel = (s) => (s < 60 ? s + ' s' : s / 60 + ' min');

/** Marks the page when animations are off here (Settings); motion.css then stops them all. */
export function applyAnimations() { document.documentElement.dataset.animations = getPref('animations') ? 'on' : 'off'; }
/** Whether movement is to be kept still: turned off here, or by the system's reduced motion. */
export const still = () => !getPref('animations') || matchMedia('(prefers-reduced-motion: reduce)').matches;
