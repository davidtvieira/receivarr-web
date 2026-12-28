// Small IndexedDB cache: per user, the channel list and the guide (key-value, store "meta").
// Older installs also have an unused "epg" store from when the guide was fetched channel by channel; it is left alone.
const open = globalThis.indexedDB && new Promise((res, rej) => {
  const r = indexedDB.open('receivarr', 1);
  r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('meta')) r.result.createObjectStore('meta'); };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}).catch(() => null);   // private mode etc.: run without a cache

async function run(store, mode, fn) {
  const db = await open;
  if (!db) return undefined;
  return new Promise((res) => {
    const t = db.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => res(q?.result);
    t.onerror = t.onabort = () => res(undefined);
  });
}

export const cache = {
  getMeta: (k) => run('meta', 'readonly', (s) => s.get(k)),
  putMeta: (k, v) => run('meta', 'readwrite', (s) => s.put(v, k)),
  clear: () => run('meta', 'readwrite', (s) => s.clear()),
};
