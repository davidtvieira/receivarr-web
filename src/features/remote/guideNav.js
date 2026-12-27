import { still } from '../../lib/prefs.js';
/**
 * Remote navigation inside the TV guide, by programme times (data-s / data-e on each block) rather than box geometry,
 * like Android TV's programme guide:
 *   - Left / Right: the previous / next programme of the same channel; the timeline slides when it is off screen;
 *     Left from a channel's first programme goes to the channel name, and Left from there to the sidebar;
 *   - Up / Down: the next channel's programme on at the "focus time"; that time is kept while you go up and down, so
 *     passing a long programme does not drift you to another hour; Up from the first channel goes to the toolbar;
 *   - Right from a channel name enters its row at the focus time (now, when now is on screen).
 * The timeline draws only the programmes near the view (one screen either side), which is all these moves need.
 */
let anchor = null;   // the focus time, ms
export const setGuideAnchor = (t) => { anchor = t; };

const smooth = () => (still() ? 'auto' : 'smooth');
const geo = (g) => ({ start: +g.dataset.start, px: +g.dataset.px, chanW: +g.dataset.chanw });
const span = (b) => [+b.dataset.s, +b.dataset.e];
const viewW = (g) => g.clientWidth - geo(g).chanW;
const timeAt = (g, left) => { const { start, px } = geo(g); return start + left / px * 60000; };
const onScreen = (g, t) => { const { start, px } = geo(g), x = (t - start) / 60000 * px; return x >= g.scrollLeft && x <= g.scrollLeft + viewW(g); };
const headH = (g) => g.querySelector('.guide__head')?.offsetHeight || 34;
const isRow = (r) => r && r.classList.contains('guide__row');

function sibling(row, dir) {
  let n = row;
  do n = dir === 'down' ? n.nextElementSibling : n.previousElementSibling; while (n && !isRow(n));
  return n;
}

// The focus time for a move away from `from`: the kept one while it falls inside the selected programme, else the start of
// that programme as far as it is on screen. Entering a row from outside: the kept time if on screen, else now, else the view's left.
function focusTime(g, from) {
  const left = timeAt(g, g.scrollLeft) + 60000;
  if (from && from.matches('.block')) {
    const [s, e] = span(from);
    if (anchor != null && anchor >= s && anchor < e) return anchor;
    return Math.min(Math.max(s, left), e - 1);
  }
  if (anchor != null && onScreen(g, anchor)) return anchor;
  const now = Date.now();
  return onScreen(g, now) ? now : left;
}

// The drawn programme of `row` on at time t, else the nearest one to it.
function pickAt(row, t) {
  let best = null, bd = Infinity;
  for (const b of row.querySelectorAll('.block')) {
    const [s, e] = span(b), d = t < s ? s - t : t >= e ? t - e + 1 : 0;
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

// Vertical scroll only: keep the row clear of the sticky time header, with one row of room around it.
export function guideRowIntoView(el) {
  const g = el.closest('.guide'), row = el.closest('.guide__row');
  if (!g || !row) return;
  const head = headH(g), h = row.offsetHeight, top = row.offsetTop, bottom = top + h;
  let t = null;
  if (top - h < g.scrollTop + head) t = top - head - h;
  else if (bottom + h > g.scrollTop + g.clientHeight) t = bottom + h - g.clientHeight;
  if (t != null) g.scrollTo({ top: Math.max(0, t), behavior: smooth() });
}

// Horizontal scroll for a sideways move: leave the view alone while the programme's start is comfortably on screen,
// otherwise bring its start to the left edge. Returns the new left.
function blockIntoView(g, b) {
  const W = viewW(g), L = g.scrollLeft, bl = b.offsetLeft, bw = b.offsetWidth;
  if (bl >= L && bl <= L + W - Math.min(bw, W / 3)) return L;
  const nl = Math.max(0, bl - 12);
  g.scrollTo({ left: nl, behavior: smooth() });
  return nl;
}

function go(el) { el.focus({ preventScroll: true }); guideRowIntoView(el); }

// Where the guide is entered from outside it (Right from the sidebar, Down from the toolbar): the playing channel's row
// when it is on screen, else the first row on screen, at the focus time.
export function guideEntry() {
  const g = document.querySelector('.guide');
  if (!g) return null;
  const head = headH(g), rows = [...g.querySelectorAll('.guide__row')];
  const shown = (r) => r.offsetTop >= g.scrollTop + head - 1 && r.offsetTop + r.offsetHeight <= g.scrollTop + g.clientHeight + 1;
  const row = rows.find((r) => r.classList.contains('is-selected') && shown(r)) || rows.find(shown) || rows[0];
  if (!row) return null;
  const t = focusTime(g, null);
  anchor = t;
  return pickAt(row, t) || row.querySelector('.guide__channel');
}

/**
 * Handle an arrow key with `from` (the selected control) inside the guide. Returns true when done (selection moved or kept),
 * false when the move leaves the guide: Up from the first row (to the toolbar) or Left from a channel name (to the sidebar).
 */
export function guideMove(from, dir) {
  const g = from.closest('.guide'), row = from.closest('.guide__row');
  if (!g || !row) return false;
  const onBlock = from.matches('.block');

  if (dir === 'up' || dir === 'down') {
    const next = sibling(row, dir);
    if (!next) return dir === 'down';   // last channel: stay; first channel: up leaves for the toolbar
    if (!onBlock) { go(next.querySelector('.guide__channel')); return true; }
    const t = focusTime(g, from);
    anchor = t;
    go(pickAt(next, t) || next.querySelector('.guide__channel'));
    return true;
  }

  if (!onBlock) {   // the channel name or its star
    if (dir === 'left') return false;
    const t = focusTime(g, null);
    anchor = t;
    const b = pickAt(row, t);
    if (b) go(b);
    return true;
  }

  const [s, e] = span(from);
  const list = [...row.querySelectorAll('.block')].filter((x) => x !== from).sort((a, b) => a.dataset.s - b.dataset.s);
  const b = dir === 'right' ? list.find((x) => +x.dataset.s >= e - 1) : list.reverse().find((x) => +x.dataset.e <= s + 1);
  if (!b) {
    if (dir === 'left') { go(row.querySelector('.guide__channel')); return true; }
    g.scrollBy({ left: viewW(g) / 2, behavior: smooth() });   // no programme drawn yet that way: slide on, keep the selection
    return true;
  }
  const nl = blockIntoView(g, b), [bs, be] = span(b);
  anchor = Math.min(Math.max(bs, timeAt(g, nl) + 60000), be - 1);
  go(b);
  return true;
}
