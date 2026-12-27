import { still } from '../../lib/prefs.js';
import { useEffect, useRef } from 'react';
import { guideEntry, guideMove, guideRowIntoView } from './guideNav.js';

/**
 * Remote-control friendly navigation (TV remotes, game pads, keyboards without a mouse):
 *   - the arrow keys move the selection to the nearest control in that direction (spatial navigation), across the nav rail,
 *     the hero, the rows, the guide and any open dialog (a dialog keeps the selection inside itself);
 *   - two zones, like Android TV: the sidebar (menu) and the content. Right in the sidebar enters the content (where you were, else its main action); Left at the content's left edge returns to the sidebar (current page);
 *   - something is always selected once a key is used: the page's main action when a page opens, the first control when a
 *     dialog opens, and the control you came from when it closes;
 *   - OK / Enter presses the selected control; I (or Info / Menu) opens the details of the selected programme card;
 *   - Back (Escape, Backspace, the remote's Back key: Tizen 10009, webOS 461, XF86Back, or the browser's own Back, which TV
 *     browsers send as history back) closes the open dialog, else leaves the watch view, else returns to Home.
 * While watching, the arrows keep their player meaning (seek, previous / next channel; shortcuts.js); dialogs still use them.
 * The page gets the class is-remote after the first such key, for a bolder selection ring; a click or touch removes it.
 */
const SEL = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[tabindex]';
const DIRS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const DIR_CODES = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };
const BACK_KEYS = new Set(['Backspace', 'BrowserBack', 'GoBack', 'XF86Back']);
const BACK_CODES = new Set([10009, 461]);   // Samsung Tizen, LG webOS

const RAIL = 'nav.nav';   // the sidebar (menu); everything else is the content
const layer = () => { const m = document.querySelectorAll('.modal-backdrop'); return m.length ? m[m.length - 1] : null; };
const area = (r) => r.width * r.height;
// A field that uses the arrows itself (up / down excepted in a one-line text field, which has no use for them).
const ownsArrows = (el, dir) => {
  if (!el) return false;
  if (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName)) return true;
  if (el.tagName !== 'INPUT') return false;
  if (/^(button|checkbox|radio|submit|reset|file|image)$/.test(el.type)) return false;
  return !(/^(text|search|url|email|tel|password|number)$/.test(el.type) && (dir === 'up' || dir === 'down'));
};

function visible(el) {
  if (el.disabled || el.tabIndex < 0 || el.closest('[aria-hidden=true],[inert]') || el.matches('.rail__arrow')) return false;
  if (!el.getClientRects().length) return false;
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden';
}

// The controls that can be selected inside `root`. A small focusable container (a card with a button inside) counts as one
// control; a big one (the hero, with Watch and More info inside) gives way to what it holds.
function candidates(root) {
  // A home row's header buttons (?, its link, the arrows) are for the mouse: on the remote, Down goes straight to the cards.
  const set = new Set([...root.querySelectorAll(SEL)].filter((e) => visible(e) && !e.closest('.home__rows .rail__head')));
  const rect = new Map([...set].map((e) => [e, e.getBoundingClientRect()]));
  const big = innerWidth * innerHeight * 0.25;
  let list = [...set].filter((e) => { for (let p = e.parentElement; p && p !== root; p = p.parentElement) if (set.has(p) && area(rect.get(p)) < big) return false; return true; });
  list = list.filter((e) => !(area(rect.get(e)) >= big && list.some((o) => o !== e && e.contains(o))));
  return list;
}

// Where to go from `from` in `dir`: the nearest control that way, preferring the ones lined up with it.
function nearest(from, list, dir) {
  const a = from.getBoundingClientRect(), horiz = dir === 'left' || dir === 'right';
  let best = null, bs = Infinity;
  for (const pass of dir === 'left' ? [0, 1] : [0]) {   // Left may fall back to a control not in the same row (the nav rail)
    for (const e of list) {
      if (e === from) continue;
      const r = e.getBoundingClientRect();
      const ok = dir === 'right' ? r.left + r.width / 2 > a.left + a.width / 2 && r.left >= a.left
        : dir === 'left' ? r.left + r.width / 2 < a.left + a.width / 2 && r.right <= a.right
        : dir === 'down' ? r.top + r.height / 2 > a.top + a.height / 2 && r.top >= a.top
        : r.top + r.height / 2 < a.top + a.height / 2 && r.bottom <= a.bottom;
      if (!ok) continue;
      const prim = dir === 'right' ? Math.max(0, r.left - a.right) : dir === 'left' ? Math.max(0, a.left - r.right) : dir === 'down' ? Math.max(0, r.top - a.bottom) : Math.max(0, a.top - r.bottom);
      const overlap = horiz ? Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top) : Math.min(r.right, a.right) - Math.max(r.left, a.left);
      if (horiz && pass === 0 && overlap < 0.3 * Math.min(r.height, a.height)) continue;   // sideways stays in its row
      const off = horiz ? Math.abs(r.top + r.height / 2 - (a.top + a.height / 2)) : Math.abs(r.left + r.width / 2 - (a.left + a.width / 2));
      const s = prim + (overlap > 0 ? 0 : -overlap * 3) + off * 0.5;
      if (s < bs) { bs = s; best = e; }
    }
    if (best) break;
  }
  return best;
}

// Up / down into a row that scrolls sideways (Home rows): land on the row first item, not the one under you, like Android TV.
function scroller(el) {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p).overflowX;
    if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth + 2) return p;
  }
  return null;
}
function rowStart(to, list) {
  const s = scroller(to);
  if (!s || s.matches('.guide')) return to;
  const r = to.getBoundingClientRect(), cy = r.top + r.height / 2;
  let first = to, fl = r.left;
  for (const e of list) {
    if (!s.contains(e)) continue;
    const b = e.getBoundingClientRect();
    if (Math.abs(b.top + b.height / 2 - cy) < Math.min(b.height, r.height) / 2 && b.left < fl) { first = e; fl = b.left; }
  }
  return first;
}

function select(el) {
  el.focus({ preventScroll: true });
  if (el.closest(RAIL)) return;   // the sidebar never scrolls: scrolling its clipped boxes nudged the whole menu sideways
  if (el.closest('.guide')) { guideRowIntoView(el); return; }   // the guide scrolls its own way (guideNav.js)
  const behavior = still() ? 'auto' : 'smooth';
  // Home rows (as on the TV app): the whole row, its title included, comes to the top of the rows, never left half
  // under the fade; the card itself only scrolls sideways.
  const rail = el.closest('.home__rows .rail'), rows = rail?.closest('.home__rows');
  if (rail && rows && rows.scrollHeight > rows.clientHeight) {
    const track = rail.querySelector('.rail__row');
    const item = track && [...track.children].find((c) => c.contains(el));
    if (item) track.scrollTo({ left: item.offsetLeft - track.offsetLeft - (track.clientWidth - item.offsetWidth) / 2, behavior });
    const top = rail.getBoundingClientRect().top - rows.getBoundingClientRect().top + rows.scrollTop - 24;
    rows.scrollTo({ top: Math.max(0, top), behavior });
    return;
  }
  el.scrollIntoView({ block: 'nearest', inline: 'center', behavior });
}

// What is selected when nothing is: a dialog's first control (not its Close button), else the page's main action, else its first control.
function firstChoice(root, noRail) {
  const m = layer(), scope = m || root, list = candidates(scope).filter((e) => !(noRail && e.closest(RAIL)));
  if (!list.length) return null;
  const marked = scope.querySelector('[data-autofocus]');
  if (marked && list.includes(marked)) return marked;
  if (m) return list.find((e) => !e.matches('.modal__x,[aria-label=Close]')) || list[0];
  const main = document.querySelector('main'), mine = list.filter((e) => main && main.contains(e));
  // The guide: enter the grid itself (guideNav.js), not the toolbar above it.
  if (main && main.querySelector('.guide .block, .guide .guide__channel')) { const g = guideEntry(); if (g) return g; }
  const play = mine.find((e) => e.matches('.hero__play,.hero .btn'));
  if (play) return play;
  const plain = mine.filter((e) => !e.matches('.hero__help,.rail__help'));
  const pool = plain.length ? plain : mine.length ? mine : list;
  return pool.reduce((b, e) => { const r = e.getBoundingClientRect(), br = b.getBoundingClientRect(); return r.top * 10000 + r.left < br.top * 10000 + br.left ? e : b; });
}

export function useRemoteNav(ctx) {
  const ref = useRef(ctx);
  ref.current = ctx;

  useEffect(() => {
    const html = document.documentElement;
    let remote = false, lastOutside = null, lastSig = null, lastContent = null;
    const sig = (e) => ({ text: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 60), cls: String(e.className).split(' ')[0] });
    const on = () => { remote = true; html.classList.add('is-remote'); };
    const off = () => { remote = false; html.classList.remove('is-remote'); };

    // Back: close the dialog, else leave the watch view, else Home. False when there is nowhere to go back to (Home itself).
    const back = (viaKey) => {
      const m = layer();
      if (m) { if (viaKey !== 'Escape') m.querySelector('.modal__x,[aria-label=Close]')?.click(); return true; }   // Escape: the dialog closes itself
      const c = ref.current;
      if (c.watching) { c.back(); return true; }
      // From the content, Back goes to the sidebar first (current page); from the sidebar it goes Home.
      const a = document.activeElement, rail = document.querySelector(RAIL);
      if (rail && !(a && a.closest && a.closest(RAIL))) {
        const it = rail.querySelector('[aria-current]') || candidates(rail)[0];
        if (it) { select(it); return true; }
      }
      if (c.section !== 'home') { c.home(); return true; }
      return false;
    };

    const current = (list) => {
      const a = document.activeElement;
      return a && a !== document.body ? list.find((e) => e === a || e.contains(a)) || null : null;
    };

    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Tab') on();   // Tab selects like the arrows do
      const dir = DIRS[e.key] || DIR_CODES[e.keyCode];
      const el = document.activeElement, m = layer();
      if (dir) {
        if (ref.current.watching && !m) return;           // the player's own arrows
        if (ownsArrows(el, dir)) return;
        // Inside the guide: moves by programme time (guideNav.js). Leaving it: Left goes to the sidebar, Up to the toolbar.
        if (!m && el && el.closest && el.closest('.guide')) {
          on(); e.preventDefault(); e.stopImmediatePropagation();
          if (guideMove(el, dir)) return;
          let out = null;
          if (dir === 'left') { const rail = document.querySelector(RAIL); out = rail && (rail.querySelector('[aria-current]') || candidates(rail)[0]); }
          else if (dir === 'up') out = nearest(el, candidates(document.body).filter((x) => !x.closest('.guide') && !x.closest(RAIL)), 'up');
          if (out) select(out);
          return;
        }
        const root = m || document.body, list = candidates(root);
        if (!list.length) return;
        on();
        const from = current(list);
        let to;
        if (!from) to = firstChoice(document.body);
        else if (m) to = nearest(from, list, dir);
        else {
          // Two zones, like an Android TV: the sidebar (menu) and the content. Arrows move inside the zone you are in; Right at
          // the sidebar enters the content (where you were, else its main action); Left at the content's left edge enters the sidebar.
          const inRail = !!from.closest(RAIL), mine = list.filter((x) => !!x.closest(RAIL) === inRail);
          to = nearest(from, mine, dir);
          if (to && to.closest('.guide') && !from.closest('.guide')) to = guideEntry() || to;   // into the guide from its toolbar
          if (to && (dir === 'up' || dir === 'down')) to = rowStart(to, mine);
          if (!to && inRail && dir === 'right') {
            const back = lastContent && lastContent.isConnected && visible(lastContent) ? lastContent : null;
            to = back || firstChoice(document.body, true);
          } else if (!to && !inRail && dir === 'left') {
            const rail = list.filter((x) => x.closest(RAIL));
            to = rail.find((x) => x.matches('[aria-current]')) || rail[0] || null;
          }
        }
        // At an edge: stay put. Either way the key is ours: it must not scroll the page or reach the player shortcuts (a channel
        // playing in the mini player would be zapped to the next one).
        e.preventDefault(); e.stopImmediatePropagation();
        if (to) select(to);
        return;
      }
      if (BACK_KEYS.has(e.key) || BACK_CODES.has(e.keyCode) || e.key === 'Escape') {
        if (e.key === 'Backspace' && el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
        if (e.key !== 'Escape') on();
        if (back(e.key) && e.key !== 'Escape') e.preventDefault();
        return;
      }
      if (e.key === 'i' || e.key === 'I' || e.key === 'Info' || e.key === 'ContextMenu' || e.keyCode === 457) {
        if (ownsArrows(el, 'left')) return;
        const b = el && el.querySelector && el.querySelector('button[aria-label="Programme details"]');
        if (b) { e.preventDefault(); b.click(); }
      }
    };
    // OK on a control that is not a real button (a card made of a div): press it. Runs after the control's own handler.
    const onEnter = (e) => {
      if (e.key !== 'Enter' || e.defaultPrevented) return;
      const a = document.activeElement;
      if (a && a.matches('[role=button],[tabindex]') && !a.matches('button,a,input,select,textarea,summary')) { on(); e.preventDefault(); a.click(); }
    };

    // TV browsers deliver the Back key as history back: keep one entry of our own to catch it, and put it back after each use.
    history.pushState({ remote: 1 }, '');
    const onPop = () => { if (back('popstate')) history.pushState({ remote: 1 }, ''); };

    // Keep something selected once a remote key has been used: a page that just opened, a dialog that just opened (selection
    // goes into it), a dialog that closed (back to where you were).
    let timer = null;
    const ensure = () => {
      if (!remote) return;
      const m = layer(), a = document.activeElement;
      if (ref.current.watching && !m) return;
      if (m ? !m.contains(a) : (!a || a === document.body || !a.isConnected)) {
        let prev = !m && lastOutside && lastOutside.isConnected && visible(lastOutside) ? lastOutside : null;
        if (!m && !prev && lastSig && lastSig.text) prev = candidates(document.body).find((e) => { const s = sig(e); return s.text === lastSig.text && s.cls === lastSig.cls; }) || null;
        const to = prev || firstChoice(document.body, true);
        if (to) to.focus({ preventScroll: true });
      }
    };
    const mo = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(ensure, 120); });
    mo.observe(document.body, { childList: true, subtree: true });
    const onFocusIn = (e) => { if (!(e.target.closest && e.target.closest('.modal-backdrop')) && !ref.current.watching) { lastOutside = e.target; lastSig = sig(e.target); if (!e.target.closest(RAIL)) lastContent = e.target; } };

    addEventListener('keydown', onKey, true);
    addEventListener('keydown', onEnter);
    addEventListener('popstate', onPop);
    addEventListener('focusin', onFocusIn);
    addEventListener('pointerdown', off, true);
    addEventListener('touchstart', off, true);
    return () => {
      removeEventListener('keydown', onKey, true); removeEventListener('keydown', onEnter);
      removeEventListener('popstate', onPop); removeEventListener('focusin', onFocusIn);
      removeEventListener('pointerdown', off, true); removeEventListener('touchstart', off, true);
      mo.disconnect(); clearTimeout(timer); off();
    };
  }, []);
}
