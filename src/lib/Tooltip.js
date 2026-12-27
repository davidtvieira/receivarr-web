// The one hover tooltip for the whole player. Nothing to add per element: any `title` (or `data-tip`) shows in this bubble
// instead of the browser's own. On first hover the title moves to data-tip, so the browser's tooltip never appears too
// (lib/i18n.js translates data-tip like title). Mouse and pen only: phones have no hover. Line breaks (\n) are kept.
import './Tooltip.css';

const DELAY = 0, EDGE = 8;
let tip = null, timer = 0, target = null;
let mx = 0, my = 0;   // the pointer, which the bubble follows

function hide() {
  clearTimeout(timer); timer = 0; target = null;
  if (tip) tip.classList.remove('is-on');
}

// Below and to the right of the pointer (clear of the cursor arrow); flipped to the other side of the pointer when it
// would run off the screen.
function place() {
  if (!tip) return;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let left = mx + 14, top = my + 20;
  if (left + w > innerWidth - EDGE) left = Math.max(EDGE, mx - w - 8);
  if (top + h > innerHeight - EDGE) top = Math.max(EDGE, my - h - 8);
  tip.style.left = left + 'px'; tip.style.top = top + 'px';
}

function show(el) {
  const text = el.getAttribute('data-tip');
  if (!text || !el.isConnected) return;
  if (!tip) { tip = document.createElement('div'); tip.className = 'tooltip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
  tip.textContent = text;
  place();
  tip.classList.add('is-on');
}

function over(e) {
  if (e.pointerType === 'touch') return;
  mx = e.clientX; my = e.clientY;
  const el = e.target.closest?.('[title],[data-tip]');
  if (el === target) return;
  hide();
  if (!el) return;
  const t = el.getAttribute('title');
  if (t) {   // take it over from the browser; keep it for screen readers when the element has no other name
    el.setAttribute('data-tip', t);
    el.removeAttribute('title');
    if (!el.hasAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', t);
  }
  if (!el.getAttribute('data-tip')) return;
  target = el;
  timer = setTimeout(() => show(el), DELAY);
}

export function installTooltips() {
  addEventListener('pointerover', over, true);
  addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; if (target && tip?.classList.contains('is-on')) place(); }, { capture: true, passive: true });
  addEventListener('pointerout', (e) => { if (target && !target.contains(e.relatedTarget)) hide(); }, true);
  for (const ev of ['pointerdown', 'keydown', 'scroll', 'blur', 'resize']) addEventListener(ev, hide, true);
}
