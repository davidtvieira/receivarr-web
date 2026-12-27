// Minimal service worker: required for installability. Everything goes to the network
// (live TV, auth and EPG must never be served stale), so there is no cache to invalidate.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
