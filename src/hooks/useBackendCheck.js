import { useEffect } from 'react';
import { config } from '../lib/config.js';
import { notifyError } from '../lib/notify.js';

// On the sign-in screen, once: is the server (and the Dispatcharr behind it) answering? A sign-in required answer (401/403) means yes.
// A dead server never answers; a 5xx is the server saying Dispatcharr is down (server/proxy.mjs). Either way a toast says so,
// instead of an empty guide or a sign-in that just fails.
export const SERVER_DOWN = 'The server isn’t answering';
export const DISPATCHARR_DOWN = 'Dispatcharr isn’t answering';

export function useBackendCheck() {
  useEffect(() => {
    const ac = new AbortController();
    (async () => {
      let r;
      try { r = await fetch('/player_api.php', { signal: AbortSignal.any([ac.signal, AbortSignal.timeout(8000)]), cache: 'no-store' }); }
      catch { if (!ac.signal.aborted && navigator.onLine !== false) notifyError(SERVER_DOWN, 12000); return; }
      if (r.status >= 500) notifyError(config.sources.dispatcharr ? DISPATCHARR_DOWN : SERVER_DOWN, 12000);
    })();
    return () => ac.abort();
  }, []);
}
