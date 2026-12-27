import { useEffect, useState } from 'react';
import { xc } from '../lib/dispatcharr/session.js';

// How many streams this account may open at once (max_connections in Dispatcharr's user info).
// undefined while loading, null if Dispatcharr doesn't give a limit.
export function useConnLimit(cred) {
  const [limit, setLimit] = useState(undefined);
  useEffect(() => {
    let dead = false;
    xc(cred, '').then((j) => { const n = parseInt(j?.user_info?.max_connections, 10); if (!dead) setLimit(n > 0 ? n : null); }).catch(() => { if (!dead) setLimit(null); });
    return () => { dead = true; };
  }, [cred]);
  return limit;
}
