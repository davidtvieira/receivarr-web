import { useCallback, useEffect, useRef, useState } from 'react';
import { cache } from '../lib/cache.js';
import { config } from '../lib/config.js';
import { AuthError } from '../lib/dispatcharr/session.js';
import { fetchGuide } from '../lib/dispatcharr/guide.js';
import { mergeGuide } from '../lib/mergeGuide.js';
import { errorText } from '../lib/errorText.js';
import { notifyWarn } from '../lib/notify.js';
import { useRefreshHours } from './useRefreshHours.js';
import { whenDue } from '../lib/whenDue.js';

// Guide data: the whole guide comes from one /xmltv.php request, matched to channels by guide id.
// The cached copy shows immediately and is only downloaded again once it is older than EPG_TTL_HOURS (then on that interval while the app is open).
export function useEpg(cred, onAuthError, channels) {
  const progs = useRef(new Map());   // stream id -> programmes
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState(false);   // the guide is in (or could not be fetched)
  const [fetched, setFetched] = useState(0);     // when the guide shown was downloaded
  const [saved, setSaved] = useState(false);     // opened on the cached guide, so nothing has to be waited for
  const hours = useRefreshHours();
  const chans = useRef(channels); chans.current = channels;
  const key = 'epg2:' + cred.u;   // bump the number when the parsed shape changes (2: programme pictures), so old caches are fetched again

  // True when a new guide came; a failure has already been told.
  const load = useCallback(async () => {
    if (!config.epg.enabled || !chans.current.length) return false;
    try {
      const map = await fetchGuide(cred, chans.current);
      // An empty answer never replaces a guide there already is.
      if (!map.size && progs.current.size) throw new Error('an empty guide');
      progs.current = mergeGuide(progs.current, map, Date.now() - 24 * 3600e3); setVersion((v) => v + 1);
      setFetched(Date.now());
      cache.putMeta(key, { fetched: Date.now(), entries: [...progs.current] });
      return true;
    } catch (e) {
      if (e instanceof AuthError) onAuthError();
      else { console.warn('guide failed', e); notifyWarn('Couldn’t update the guide · ' + errorText(e)); }
      return false;
    }
  }, [cred, onAuthError, key]);

  // Once the channels are known: show the cached guide, download again only if it is older than EPG_TTL_HOURS,
  // then keep refreshing on that interval while the app is open.
  const ready = channels.length > 0;
  useEffect(() => {
    if (!ready || !config.epg.enabled) return undefined;
    let dead = false, stop = null;
    const ttl = Math.max(0.1, hours) * 3600e3;
    const schedule = (wait) => { stop = whenDue(Date.now() + wait, async () => { await load(); if (!dead) schedule(ttl); }); };
    cache.getMeta(key).then(async (c) => {
      if (dead) return;
      if (c?.entries?.length) { progs.current = new Map(c.entries); setVersion((v) => v + 1); setFetched(c.fetched); }
      const age = c ? Date.now() - c.fetched : Infinity;
      // A cached guide that hasn't run out opens the app; a stale one is replaced behind it.
      if (c?.entries?.some(([, list]) => list.some((p) => p.e > Date.now()))) { setSaved(true); setLoaded(true); }
      if (age >= ttl) { await load(); if (!dead) { setLoaded(true); schedule(ttl); } } else { setLoaded(true); schedule(ttl - age); }
    });
    return () => { dead = true; stop?.(); };
  }, [ready, load, key, hours]);

  const clear = useCallback(() => { progs.current = new Map(); setVersion((v) => v + 1); }, []);
  return { progsFor: (id) => progs.current.get(id) || [], version, clear, fetched, refresh: load, saved, loaded: loaded || !config.epg.enabled };
}
