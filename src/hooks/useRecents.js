import { useCallback, useState } from 'react';
import { userLS } from '../lib/storage.js';
import { useProfileValue } from '../lib/profile.js';

const MAX = 12;

// Channels you played lately, most recent first (synced across devices, src/lib/profile.js), and how many times each channel was
// opened (kept in the browser, per user). The counts order Home's "On now" row. Also how often each programme category (Futebol, Filme, …) was
// watched: a programme's categories count once it has played for two minutes. They order "Starting soon".
export function useRecents(user) {
  const LS = userLS(user);
  const [ids, setIds] = useProfileValue(user, 'recents', []);
  const [counts, setCounts] = useState(() => LS.get('watchCounts', {}));
  const [cats, setCats] = useState(() => LS.get('catCounts', {}));
  // Favourite programme categories, chosen by the user (Home's category picker); they order Home. In the order picked.
  // Saved in the user's profile (synced across devices).
  const [favCats, setFavCats] = useProfileValue(user, 'favCats', []);
  const add = useCallback((id) => {
    setIds((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, MAX));
    setCounts((prev) => { const next = { ...prev, [id]: (prev[id] || 0) + 1 }; LS.set('watchCounts', next); return next; });
  }, [user]);   // eslint-disable-line react-hooks/exhaustive-deps
  const addCats = useCallback((list) => {
    setCats((prev) => { const next = { ...prev }; for (const c of list) next[c] = (next[c] || 0) + 1; LS.set('catCounts', next); return next; });
  }, [user]);   // eslint-disable-line react-hooks/exhaustive-deps
  // The programme last watched ({ id: channel, s, e, title }), for Home's Continue watching card.
  const [last, setLast] = useProfileValue(user, 'lastProg', null);
  const clear = useCallback(() => { setIds([]); setLast(null); }, [setIds, setLast]);
  return { ids, counts, cats, add, addCats, clear, last, setLast, favCats, setFavCats };
}
