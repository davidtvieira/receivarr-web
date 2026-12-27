import { LS } from './storage.js';
// Language: English (the source text) or Portuguese (Portugal). The interface is written in English; in Portuguese this
// module swaps the app's own text for its translation as it appears on screen (text, tooltips, labels, placeholders),
// matching whole strings only, so channel names and programme titles are left alone. Dates and times follow pt-PT.
// Each browser picks its own language in Settings; until then (Automatic) it follows the browser's.
import { PT, ptPatterns } from './i18n.pt.js';

export let lang = 'en';

/** The Portuguese for an English interface string (whole string, surrounding spaces kept), or the string itself. */
let PATTERNS = null;
export function t(s) {
  if (lang !== 'pt' || typeof s !== 'string') return s;
  if (s.includes('\n')) { const parts = s.split('\n'); const out = parts.map(t); return out.some((x, i) => x !== parts[i]) ? out.join('\n') : s; }   // tooltips over several lines: each line
  if (!PATTERNS) PATTERNS = ptPatterns(t);
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  const core = m[2];
  if (!core) return s;
  let out = PT[core];
  if (out == null) {
    for (const [re, rep] of PATTERNS) { if (re.test(core)) { out = core.replace(re, rep); break; } }
  }
  return out == null ? s : m[1] + out + m[3];
}

const ATTRS = ['title', 'aria-label', 'placeholder', 'data-tip', 'alt'];
function translateNode(n) {
  if (n.nodeType === 3) {
    const v = n.nodeValue, w = t(v);
    if (w !== v) n.nodeValue = w;
    return;
  }
  if (n.nodeType !== 1) return;
  if (n.closest?.('[translate="no"], .notranslate')) return;
  for (const a of ATTRS) {
    const v = n.getAttribute?.(a);
    if (v) { const w = t(v); if (w !== v) n.setAttribute(a, w); }
  }
  if (n.tagName === 'SCRIPT' || n.tagName === 'STYLE') return;
  for (let c = n.firstChild; c; c = c.nextSibling) translateNode(c);
}

/** What is picked in Settings: 'en', 'pt', or 'auto' (the browser's own language). */
export const langChoice = () => { const l = LS.get('lang', 'auto'); return l === 'en' || l === 'pt' ? l : 'auto'; };
/** The language to show: the one picked, else Portuguese on a Portuguese browser and English on any other. */
export const savedLang = () => { const l = langChoice(); return l !== 'auto' ? l : /^pt\b/i.test(navigator.language || '') ? 'pt' : 'en'; };

/** Starts translating the page (Portuguese only): what is there now, and everything React adds or changes later. */
export function startI18n(l) {
  lang = l === 'pt' ? 'pt' : 'en';
  if (lang !== 'pt') return;
  document.documentElement.lang = 'pt-PT';
  // Dates and times in Portugal's format where the app asks for "the browser's" locale.
  for (const f of ['toLocaleDateString', 'toLocaleTimeString', 'toLocaleString']) {
    const orig = Date.prototype[f];
    Date.prototype[f] = function (loc, opts) { return orig.call(this, loc == null || (Array.isArray(loc) && !loc.length) ? 'pt-PT' : loc, opts); };
  }
  const titleEl = document.querySelector('title');
  const fixTitle = () => { const w = t(document.title); if (w !== document.title) document.title = w; };
  fixTitle();
  if (titleEl) new MutationObserver(fixTitle).observe(titleEl, { childList: true, characterData: true, subtree: true });
  const run = () => translateNode(document.body);
  run();
  new MutationObserver((list) => {
    for (const r of list) {
      if (r.type === 'characterData') translateNode(r.target);
      else if (r.type === 'attributes') attrOnly(r.target, r.attributeName);
      else r.addedNodes.forEach(translateNode);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
function attrOnly(el, a) {
  const v = el.getAttribute?.(a);
  if (v) { const w = t(v); if (w !== v) el.setAttribute(a, w); }
}
