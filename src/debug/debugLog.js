// Debug mode (DEBUG in .env): a ring buffer of what happened in this tab, for the debug panel and bug reports.
// Records JavaScript errors, rejected promises, console errors and warnings, and every fetch (method, address, status,
// time). Passwords are blanked from addresses (Xtream puts them in the query and in /live/user/pass/ paths).
const MAX = 300;
const entries = [];
const subs = new Set();
let counter = 0;

export const redact = (s) => String(s)
  .replace(/(password|pass|pwd|token)=([^&\s]*)/gi, '$1=***')
  .replace(/\/(live|movie|series|timeshift)\/([^/\s]+)\/([^/\s]+)\//g, '/$1/$2/***/');

function push(kind, text, extra) {
  entries.push({ id: ++counter, t: Date.now(), kind, text: redact(text).slice(0, 2000), ...(extra || {}) });
  if (entries.length > MAX) entries.splice(0, entries.length - MAX);
  subs.forEach((f) => f());
}

export const log = {
  note: (text) => push('note', text),
  entries: () => entries,
  errors: () => entries.filter((e) => e.kind === 'error').length,
  clear: () => { entries.length = 0; subs.forEach((f) => f()); },
  subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
};

let installed = false;
export function installDebugLog() {
  if (installed) return; installed = true;
  addEventListener('error', (e) => push('error', `${e.message || 'Error'}${e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno}:${e.colno})` : ''}`, { stack: e.error?.stack }));
  addEventListener('unhandledrejection', (e) => push('error', 'Unhandled promise: ' + (e.reason?.message || e.reason), { stack: e.reason?.stack }));
  for (const level of ['error', 'warn']) {
    const orig = console[level].bind(console);
    console[level] = (...args) => {
      try { push(level === 'error' ? 'error' : 'warn', args.map((a) => (a instanceof Error ? a.message : typeof a === 'string' ? a : JSON.stringify(a))).join(' ')); } catch { /* unloggable */ }
      orig(...args);
    };
  }
  const origFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || String(input);
    const method = (init?.method || input?.method || 'GET').toUpperCase();
    const t0 = performance.now();
    try {
      const res = await origFetch(input, init);
      const ms = Math.round(performance.now() - t0);
      push(res.ok ? 'net' : 'neterr', `${method} ${url} → ${res.status} · ${ms} ms`);
      return res;
    } catch (err) {
      if (err?.name !== 'AbortError') push('neterr', `${method} ${url} → failed (${err?.message || err}) · ${Math.round(performance.now() - t0)} ms`);
      throw err;
    }
  };
  addEventListener('online', () => push('note', 'Browser went online'));
  addEventListener('offline', () => push('warn', 'Browser went offline'));
  push('note', 'Debug log started · ' + navigator.userAgent);
}
