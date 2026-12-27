import { useCallback, useMemo } from 'react';
import { useProfileValue } from '../lib/profile.js';

// Favourite channels, saved in the user's profile (synced across devices, src/lib/profile.js).
export function useFavourites(user) {
  const [list, setList] = useProfileValue(user, 'favs', []);
  const favs = useMemo(() => new Set(list), [list]);
  const toggle = useCallback((id) => {
    setList((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, [setList]);
  return { favs, toggle };
}
