import { useCallback, useEffect, useRef, useState } from 'react';
import { errorText } from '../lib/errorText.js';
import { AuthError, xc } from '../lib/dispatcharr/session.js';
import { mapChannels } from '../lib/dispatcharr/channels.js';
import { cache } from '../lib/cache.js';
import { useRefreshHours } from './useRefreshHours.js';
import { whenDue } from '../lib/whenDue.js';
import { notifyError, notifyWarn } from '../lib/notify.js';

// Channel list: the cached copy is shown at once. It is fetched again, behind the app, only when the refresh
// interval has passed (Settings, else EPG_TTL_HOURS), as the guide is (also while the app stays open).
export function useChannels(cred, onAuthError) {
  const [data, setData] = useState({ channels: [], groups: {} });
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);   // the fresh list is in (or could not be fetched)

  const [asked, setAsked] = useState(0);   // "Refresh now" in Settings
  const waiting = useRef(null);
  const refresh = useCallback(() => new Promise((done) => { waiting.current = done; setAsked((n) => n + 1); }), []);

  const hours = useRefreshHours();
  const [due, setDue] = useState(0);   // the interval passed while the app was open
  const done = useRef(0);   // how many "Refresh now" have been fetched

  useEffect(() => {
    let dead = false, stop = null;
    const ttl = Math.max(0.1, hours) * 3600e3;
    const later = (wait) => { stop = whenDue(Date.now() + wait, () => setDue((n) => n + 1)); };
    if (!asked && !due) setReady(false);
    (async () => {
      const cached = await cache.getMeta('channels:' + cred.u);
      if (dead) return;
      if (cached) setData(mapChannels(cached.rows, cached.cats));
      const age = cached ? Date.now() - cached.fetched : Infinity;
      if (age < ttl && asked === done.current) { setReady(true); later(ttl - age); return; }
      done.current = asked;
      if (cached) setReady(true);   // the saved list is used while the new one is fetched
      try {
        const [rows, cats] = await Promise.all([xc(cred, 'get_live_streams'), xc(cred, 'get_live_categories')]);
        if (dead) return;
        if (!rows?.length && cached?.rows?.length) throw new Error('no channels in the answer');
        setData(mapChannels(rows, cats));
        setError('');
        cache.putMeta('channels:' + cred.u, { fetched: Date.now(), rows, cats });
      } catch (e) {
        if (e instanceof AuthError) onAuthError();
        else if (!dead) {
          setError(e.message);
          console.warn('channels failed', e);
          if (cached) notifyWarn('Couldn’t update the channels · ' + errorText(e));
          else notifyError('Couldn’t load the channels · ' + errorText(e), 8000);
        }
      }
      if (!dead) { setReady(true); waiting.current?.(); later(ttl); }
    })();
    return () => { dead = true; stop?.(); };
  }, [cred, asked, due, hours]);   // eslint-disable-line react-hooks/exhaustive-deps

  return { ...data, error, ready, refresh };
}
