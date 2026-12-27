// Small wrappers over localStorage: LS for page-wide values, userLS for settings kept per signed-in user.
export const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem(k),
};

// Settings saved per signed-in user, so two people sharing a browser don't see each other's favourites, recents, volume or theme.
// Values saved before this existed (one shared copy) move to the first user who opens the app.
const LEGACY = ['favs', 'recents', 'vol', 'theme'];
export const userLS = (user) => {
  const key = (k) => `u:${user}:${k}`;
  return {
    get: (k, d) => {
      try {
        let raw = localStorage.getItem(key(k));
        if (raw == null && LEGACY.includes(k) && k !== 'theme' && localStorage.getItem(k) != null) {
          raw = localStorage.getItem(k); localStorage.setItem(key(k), raw); localStorage.removeItem(k);
        }
        return raw == null ? d : (JSON.parse(raw) ?? d);
      } catch { return d; }
    },
    set: (k, v) => localStorage.setItem(key(k), JSON.stringify(v)),
  };
};
