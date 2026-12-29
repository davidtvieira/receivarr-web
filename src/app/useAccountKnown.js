import { useEffect, useState } from 'react';
import { apiSession } from '../lib/dispatcharr/apiSession.js';

const LIMIT = 10e3;

/**
 * Whether the server has said who this viewer is and what they may do: the app opens on that, so nothing (Recordings) turns up
 * afterwards. One that takes too long doesn't keep the app closed: it opens on what was last known. A saved sign-in that is
 * worth nothing any more goes back to the sign-in page.
 */
export function useAccountKnown(cred, onSignOut) {
  const [known, setKnown] = useState(false);
  useEffect(() => {
    let live = true;
    const done = () => { if (live) setKnown(true); };
    const limit = setTimeout(done, LIMIT);
    apiSession(cred).then((s) => { if (live && s.signedOut) onSignOut(); else done(); });
    return () => { live = false; clearTimeout(limit); };
  }, [cred, onSignOut]);
  return known;
}
