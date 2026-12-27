// What follows the viewer to every device and app, kept by the companion server when there is one (without it, everything stays
// in this browser): favourites, look, language, rewind step, stretched pictures, and what they watched and searched for.
// The rest (local rewind, animations, Multiview layout, PIN…) belongs to each device. The browser keeps its own copy, so the page
// opens at once. `agreed` is what the server last said: whatever differs from it was changed here since, also while offline, and
// is sent; for everything else the server's copy wins.
import { useCallback, useEffect, useState } from 'react';
import { config } from './config.js';
import { notifyWarn } from './notify.js';
import { loadCred } from './dispatcharr/session.js';
import { langChoice, lang, savedLang } from './i18n.js';
import { setPref } from './prefs.js';
import { LS, userLS } from './storage.js';
import { applyAccent } from './themes.js';
import { changes, same } from './profileDiff.js';

const EVENT = 'profile-loaded';
const USER_KEYS = ['favs', 'favCats', 'recents', 'searches', 'lastProg'];
const PAGE_KEYS = { theme: 'mode', accent: 'accent', rewindStep: 'rewindStep', stretch: 'stretch' };   // theirs: this page's; one copy for whoever is signed in

/** What this browser holds, as the companion keeps it; what was never picked is left out. */
function snapshot(user, agreed) {
  const ls = userLS(user), out = {};
  for (const k of USER_KEYS) { const v = ls.get(k, undefined); if (v !== undefined && k !== 'lastProg') out[k] = v; }
  const last = ls.get('lastProg', undefined);
  if (last) out.lastWatched = { id: String(last.id), start: last.s };
  else if (agreed.lastWatched) out.lastWatched = {};
  for (const [k, own] of Object.entries(PAGE_KEYS)) { const v = LS.get(own, undefined); if (v !== undefined) out[k] = v; }
  if (LS.get('lang', undefined) !== undefined) out.lang = langChoice();
  return out;
}

function keep(user, k, v) {
  if (k === 'lastWatched') userLS(user).set('lastProg', v.id == null ? null : { id: v.id, s: v.start });
  else if (k === 'rewindStep' || k === 'stretch') setPref(k, v);
  else if (k === 'accent') { LS.set('accent', v); applyAccent(); }
  else if (k === 'theme') LS.set('mode', v);
  else if (k === 'lang') LS.set('lang', v);
  else if (USER_KEYS.includes(k)) userLS(user).set(k, v);
}

const post = async (cred, body) => {
  const r = await fetch('/profile', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ u: cred.u, p: cred.p, ...body }) });
  if (!r.ok) throw new Error('profile ' + r.status);
  return (await r.json()).profile;
};

/** "Refresh now": the companion reads the guide again too, for new pictures. */
export function refreshCompanion(cred) {
  if (config.companion === 'on') fetch('/refresh', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ u: cred.u, p: cred.p }) }).catch(() => {});
}

async function sync(cred, pull) {
  const ls = userLS(cred.u), agreed = ls.get('agreed', {});
  // Someone else used this page last: its look is theirs, not a change of this viewer's.
  if (LS.get('profileOf', null) !== cred.u) for (const k of [...Object.keys(PAGE_KEYS), 'lang']) delete agreed[k];
  const had = snapshot(cred.u, agreed), { set, add, any } = changes(had, agreed);
  if (!pull && !any && Object.keys(had).every((k) => k in agreed)) return;
  let remote = await post(cred, { set, add });
  const missing = Object.fromEntries(Object.entries(had).filter(([k]) => !(k in remote)));
  if (Object.keys(missing).length) remote = await post(cred, { set: missing });
  const now = snapshot(cred.u, agreed);
  // Changed again while it was away: left for the next time.
  for (const [k, v] of Object.entries(remote)) if (same(now[k], had[k]) && !same(v, had[k])) keep(cred.u, k, v);
  ls.set('agreed', remote); LS.set('profileOf', cred.u);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { user: cred.u } }));
}

// One at a time.
let queue = Promise.resolve(), last = 0;
const inTurn = (cred, pull) => { queue = queue.catch(() => {}).then(() => sync(cred, pull)); return queue; };

// Once per sign-in (Shell).
export async function syncProfile(cred) {
  last = Date.now();
  try { await inTurn(cred, true); } catch { if (config.companion === 'on') notifyWarn('Couldn’t load your settings'); return; }
  if (savedLang() !== lang) location.reload();   // another language was picked on another device
}

/** Back on this page: what changed on another device meanwhile, asked at most once a minute. */
export function resyncProfile(cred) {
  if (config.companion !== 'on' || Date.now() - last < 60000) return;
  last = Date.now();
  inTurn(cred, true).catch(() => {});
}

// Changes are sent a second after the last one, together; what can't be sent now goes the next time.
let timer = 0;
export function pushProfile() {
  if (config.companion !== 'on') return;
  clearTimeout(timer);
  timer = setTimeout(() => { const cred = loadCred(); if (cred) inTurn(cred, false).catch(() => {}); }, 1000);
}

/** Calls [fn] whenever the server's copy has been applied. */
export const onProfile = (fn) => { window.addEventListener(EVENT, fn); return () => window.removeEventListener(EVENT, fn); };

// A saved value: [value, set]; synced to the server only for USER_KEYS, otherwise kept in this browser (per user). set takes a value or an updater (prev => next). legacy: a page-wide localStorage key the
// value used to live in, read when this user has none yet.
export function useProfileValue(user, key, def, legacy) {
  const read = useCallback(() => {
    const v = userLS(user).get(key, undefined);
    return v !== undefined ? v : legacy ? LS.get(legacy, def) : def;
  }, [user, key]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [value, setValue] = useState(read);
  useEffect(() => {
    const on = (e) => { if (e.detail.user === user) setValue(read()); };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [user, read]);
  const set = useCallback((next) => {
    setValue((prev) => {
      const v = typeof next === 'function' ? next(prev) : next;
      userLS(user).set(key, v); if (USER_KEYS.includes(key)) pushProfile();   // the rest stays in this browser
      return v;
    });
  }, [user, key]);
  return [value, set];
}
