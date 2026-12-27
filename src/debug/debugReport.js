import { log, redact } from './debugLog.js';

// Everything useful for a bug report, with no passwords: app and server state, this browser, saved settings, the log.
const safeLS = () => {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (/cred|token|pass/i.test(k)) { out[k] = '***'; continue; }
    const v = localStorage.getItem(k) || '';
    out[k] = v.length > 400 ? `(${v.length} chars) ` + v.slice(0, 200) + '…' : v;
  }
  return out;
};
const getJSON = async (u) => { try { const r = await fetch(u, { cache: 'no-store' }); return r.ok ? await r.json() : { status: r.status }; } catch (e) { return { error: String(e?.message || e) }; } };

export async function buildReport(extra = {}) {
  let user = null;
  try { user = JSON.parse(localStorage.getItem('cred') || 'null')?.u || null; } catch { /* none */ }
  const [about, server] = await Promise.all([getJSON('/about.json'), getJSON('/debug.json')]);
  return {
    when: new Date().toISOString(),
    page: redact(location.href),
    user,
    app: about,
    server,
    browser: {
      userAgent: navigator.userAgent, language: navigator.language, online: navigator.onLine,
      screen: `${screen.width}×${screen.height} @${devicePixelRatio}x`, viewport: `${innerWidth}×${innerHeight}`,
      theme: document.documentElement.dataset.theme, accent: document.documentElement.dataset.accent,
      standalone: matchMedia('(display-mode: standalone)').matches, touch: matchMedia('(pointer: coarse)').matches,
      memoryMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : undefined,
    },
    storage: safeLS(),
    log: log.entries().map((e) => ({ ...e, t: new Date(e.t).toISOString() })),
    ...extra,
  };
}
