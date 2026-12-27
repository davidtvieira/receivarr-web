import { useEffect, useRef } from 'react';
import { setGuideAnchor } from '../remote/guideNav.js';

// What the help dialog lists. Keys are display text; the handler below is the source of truth for behaviour.
export const SHORTCUT_GROUPS = [
  ['Playback', [
    ['Space or K', 'Pause / play'],
    ['M', 'Mute / unmute'],
    ['− and =', 'Volume down / up'],
    ['F', 'Fullscreen'],
    ['P', 'Picture in picture'],
    ['A', 'Picture size: fit / fill / stretch'],
  ]],
  ['Channels', [
    ['↑ and ↓', 'Previous / next channel'],
    ['0–9', 'Type a channel number (plays after a moment, or press Enter)'],
    ['S', 'Add / remove favourite'],
    ['Space', 'On Explore: add / remove the selected channel from favourites'],
    ['/', 'Search'],
  ]],
  ['Go back in time', [
    ['←', 'Rewind (catch-up channels)'],
    ['→', 'Forward'],
    ['L', 'Back to live'],
  ]],
  ['Guide', [
    ['N or Space', 'Scroll to now'],
    [', and .', 'Scroll earlier / later'],
    ['? or H', 'Show this list'],
    ['Esc', 'Close'],
  ]],
  ['Remote control', [
    [['↑', '↓', '←', '→'], 'Move the selection (while watching: change channel, seek)'],
    [['→'], 'In the sidebar: go to the content'],
    [['←'], "At the content's left edge: go to the sidebar"],
    [['↑', 'and', '↓'], 'Between rows: land on the first item'],
    [['Enter', 'or', 'OK'], 'Open or play the selected item'],
    [['Back', 'or', 'Esc'], 'Close the dialog, leave the watch view, go to the sidebar, then Home'],
    [['I'], 'Details of the selected programme'],
    [['Play/Pause', 'CH+/CH−'], "The remote's media and channel keys"],
  ]],
];

/**
 * Global keyboard shortcuts. `ctx` is read on every key press, so it always sees current state:
 * { player, guide, channels, visible, sel, favs, help, setHelp, pick, toggleFav, backToLive, say, openSearch? }
 */
export function useShortcuts(ctx) {
  const ref = useRef(ctx);
  ref.current = ctx;
  const typed = useRef({ text: '', timer: null });

  useEffect(() => {
    let spaceHandled = false;

    const goToNumber = (text) => {
      const { channels, pick, say } = ref.current;
      const c = channels.find((x) => x.num === +text);
      typed.current.text = '';
      if (c) { pick(c); say(`${c.num} · ${c.name}`); } else say(`No channel ${text}`);
    };

    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      const { player: p, guide: g, visible, sel, help, setHelp, pick, toggleFav, backToLive, say } = ref.current;
      const k = e.key, lower = k.toLowerCase(), stop = () => e.preventDefault();

      if (k === '?' || lower === 'h') { stop(); setHelp(!help); return; }
      if (k === 'Escape') { setHelp(false); return; }
      if (help) return;

      // Remote media and channel keys (names, and the codes of Tizen / webOS TVs).
      const kc = e.keyCode, step = (d) => { if (!sel) return; const i = visible.findIndex((c) => c.id === sel.id); const n = visible[i + d]; if (i >= 0 && n) { stop(); pick(n); } };
      if (k === 'MediaPlayPause' || k === 'MediaPlay' || k === 'MediaPause' || kc === 415 || kc === 19 || kc === 10252) { stop(); p.current?.togglePlay(); return; }
      if (k === 'ChannelUp' || k === 'MediaTrackNext' || kc === 427) { step(1); return; }
      if (k === 'ChannelDown' || k === 'MediaTrackPrevious' || kc === 428) { step(-1); return; }

      if (/^[0-9]$/.test(k)) {
        stop();
        clearTimeout(typed.current.timer);
        typed.current.text += k;
        say(`Channel ${typed.current.text}…`, 2000);
        const t = typed.current.text;
        typed.current.timer = setTimeout(() => goToNumber(t), 1500);
        return;
      }
      if (k === 'Enter' && typed.current.text) { stop(); clearTimeout(typed.current.timer); goToNumber(typed.current.text); return; }

      if (k === 'Enter' && document.activeElement === document.body) { stop(); p.current?.togglePlay(); return; }   // OK on a remote: pause / play
      if (k === ' ' && document.activeElement.closest?.('.guide') && g.current) { stop(); spaceHandled = true; g.current.toNow(); setGuideAnchor(Date.now());
        // The selection moves with the view: onto the programme on now in the same row (so the next arrow starts from there).
        const row = document.activeElement.closest('.guide__row'), now = row?.querySelector('.block.is-now');
        if (now) now.focus({ preventScroll: true });
        return; }   // in the guide, Space scrolls to now (like N)
      if (k === ' ' || lower === 'k') { stop(); spaceHandled = k === ' '; p.current?.togglePlay(); return; }
      if (lower === 'm') { p.current?.toggleMute(); return; }
      if (lower === 'f') { p.current?.fullscreen(); return; }
      if (lower === 'p') { p.current?.pip(); return; }
      if (lower === 'a') { p.current?.cycleFit(); return; }
      if (k === '-') { p.current?.volumeBy(-0.1); return; }
      if (k === '=' || k === '+') { p.current?.volumeBy(0.1); return; }
      if (k === 'ArrowLeft') { stop(); p.current?.skip(-1); return; }
      if (k === 'ArrowRight') { stop(); p.current?.skip(1); return; }
      if (lower === 'l') { p.current?.liveEdge(); backToLive(); return; }
      if (lower === 's' && sel) { toggleFav(sel.id); return; }   // toggleFav confirms with a toast
      if (k === '/') { stop(); const { openSearch } = ref.current; if (openSearch) openSearch(); else document.getElementById('search')?.focus(); return; }
      if (lower === 'n') { g.current?.toNow(); return; }
      if (k === ',') { g.current?.by(-180); return; }
      if (k === '.') { g.current?.by(180); return; }
      if (k === 'ArrowUp' || k === 'ArrowDown') {
        if (!sel) return;
        const i = visible.findIndex((c) => c.id === sel.id);
        const next = visible[k === 'ArrowUp' ? i - 1 : i + 1];
        if (i >= 0 && next) { stop(); pick(next); }
      }
    };
    // A focused button would also "click" on Space; swallow that once handled.
    const onKeyUp = (e) => { if (e.key === ' ' && spaceHandled) { e.preventDefault(); spaceHandled = false; } };

    addEventListener('keydown', onKey);
    addEventListener('keyup', onKeyUp);
    return () => { removeEventListener('keydown', onKey); removeEventListener('keyup', onKeyUp); };
  }, []);
}
