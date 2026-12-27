import { useEffect, useState } from 'react';
import { LS } from '../lib/storage.js';
import { apiFetch, apiSession } from '../lib/dispatcharr/apiSession.js';

// The public IP Dispatcharr sees (its VPN's, if it uses one). Asked as the viewer: shown only when their Dispatcharr web
// login (same as the Xtream one) works. `again` asks anew (Account's Refresh).
export function usePublicIp(cred, again = 0) {
  // The last answer is kept per user and shown at once; the fresh one replaces it (or hides it when the viewer turns out
  // to have no web login). A failed request keeps what is shown.
  const [ip, setIp] = useState(() => LS.get('ip:' + cred.u, null));
  useEffect(() => {
    let live = true;
    (async () => {
      const ses = await apiSession(cred);
      if (ses.uncertain) return;   // the server could not tell (logins rate-limited): keep what is shown
      if (!ses.token) { if (live) { LS.set('ip:' + cred.u, null); setIp(null); } return; }   // no web login (any more)
      const r = await apiFetch(cred, '/ip.json', { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json(), v = j.ip ? j : null;   // no ip: this viewer has no web login, so hide it
      if (!live) return;
      LS.set('ip:' + cred.u, v); setIp(v);
    })().catch(() => {});
    return () => { live = false; };
  }, [cred, again]);
  return ip;
}
