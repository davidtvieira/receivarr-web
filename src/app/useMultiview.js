import { useCallback, useEffect, useRef, useState } from 'react';
import { useConnLimit } from '../hooks/useConnLimit.js';
import { useProfileValue } from '../lib/profile.js';

export const LAYOUTS = ['pip', 'row', 'col', 'grid'];

/**
 * Multiview: several channels at once. The grid is just the list of channels in it (no empty tiles); the layout
 * (grid, side by side, stacked, focus) is picked over the grid (MultiView.jsx). One tile has the sound (`audio`).
 * Tile 0 is the normal player, so switching Multiview on never reloads the channel being watched.
 *   keys: each tile's player, moving with its channel (a swap, or a tile left alone), so nothing reconnects; solo: the player
 *   on screen outside Multiview.
 *   onLeave(channelId) is called when Multiview ends, with the channel the normal player should carry on with.
 */
export function useMultiview({ cred, playId, recording = 0, onLeave }) {
  // How many tiles: this account's stream limit in Dispatcharr (max_connections), up to 9 on screen; no limit set there = 4.
  // A limit of 1 = no Multiview.
  const connLimit = useConnLimit(cred);
  // A recording running takes one of those streams, so it leaves room for one screen less (screens already open stay).
  const limit = Math.min(9, connLimit || 4);
  const max = connLimit ? Math.max(1, Math.min(9, connLimit - recording)) : limit;
  const available = connLimit !== undefined && limit >= 2;

  // audio: the tile heard, -1 = all muted. Tile 0 is the main one (the normal player, with its full controls; the big one in
  // picture in picture); promote(i) swaps tile i into place 0, its sound going with it.
  const [state, setState] = useState({ on: false, tiles: [], keys: [], solo: 0, audio: 0, pending: null });
  const lastKey = useRef(0);   // the newest player's key
  const ref = useRef(state); ref.current = state;
  // The layout (grid / row = side by side / col = stacked / pip), saved in the user's profile. The watch page also follows it (the channel panel).
  const [savedLayout, setLayout] = useProfileValue(cred.u, 'mvLayout', 'pip', 'mvLayout');
  const layout = LAYOUTS.includes(savedLayout) && !(savedLayout === 'grid' && limit < 3) ? savedLayout : 'pip';   // default: picture in picture
  const leave = useRef(onLeave); leave.current = onLeave;

  const exit = useCallback((id) => {   // back to the normal player, on `id` or the tile that had the sound
    const m = ref.current, keep = id || m.tiles[m.audio] || m.tiles[0] || null;
    // the player already showing `keep` is the one that stays
    setState({ on: false, tiles: [], keys: [], solo: m.keys[m.tiles.indexOf(keep)] ?? m.solo, audio: 0, pending: null });
    leave.current(keep);
  }, []);
  const toggle = useCallback(() => {
    if (ref.current.on) { exit(); return; }
    setState((m) => ({ on: true, tiles: playId ? [playId] : [], keys: playId ? [m.solo] : [], solo: m.solo, audio: 0, pending: null }));
  }, [playId, exit, max]);

  // A picked channel: already in the grid → says so; while there is an empty screen it goes straight there; with every
  // screen taken it waits in `pending` and a dialog (MultiviewPick) asks which one it replaces.
  const room = useRef(max); room.current = max;
  const add = useCallback((id) => {
    const m = ref.current;
    if (m.tiles.includes(id)) return;
    const key = m.tiles.length ? ++lastKey.current : null;   // the first screen is the normal player
    setState((s) => (s.tiles.length < room.current ? { ...s, tiles: [...s.tiles, id], keys: [...s.keys, key ?? s.solo] } : { ...s, pending: id }));
  }, []);
  // The dialog's answer: it replaces screen `at`, whose sound and place stay as they were.
  const place = useCallback((at) => setState((m) => {
    if (!m.pending || m.tiles.includes(m.pending)) return { ...m, pending: null };
    const tiles = [...m.tiles]; tiles[at] = m.pending;
    return { ...m, tiles, pending: null };
  }), []);
  const cancelPick = useCallback(() => setState((m) => ({ ...m, pending: null })), []);
  const setAudio = useCallback((i) => setState((m) => ({ ...m, audio: i })), []);
  const promote = useCallback((i) => setState((m) => {
    if (i <= 0 || i >= m.tiles.length) return m;
    const tiles = [...m.tiles]; [tiles[0], tiles[i]] = [tiles[i], tiles[0]];
    const keys = [...m.keys]; [keys[0], keys[i]] = [keys[i], keys[0]];
    return { ...m, tiles, keys, audio: m.audio === i ? 0 : m.audio === 0 ? i : m.audio };
  }), []);
  // Removing the last-but-one tile ends Multiview on the one left.
  const remove = useCallback((i) => {
    const m = ref.current, tiles = m.tiles.filter((_, j) => j !== i);
    if (tiles.length <= 1) { exit(tiles[0] || null); return; }
    const shift = (k) => (i === k ? 0 : i < k ? k - 1 : k);
    setState({ ...m, tiles, keys: m.keys.filter((_, j) => j !== i), audio: m.audio < 0 ? -1 : shift(m.audio) });
  }, [exit]);

  useEffect(() => {   // the limit dropped: trim, or leave Multiview
    if (!state.on) return;
    if (!available) exit();
    else if (state.tiles.length > limit) { setState((m) => ({ ...m, tiles: m.tiles.slice(0, limit), keys: m.keys.slice(0, limit), audio: Math.min(m.audio, limit - 1) })); }
  }, [limit, available]);   // eslint-disable-line react-hooks/exhaustive-deps

  // lead: the tile that stands for the grid (the big one in pip, else the one heard): the mini player and the fullscreen button use it.
  const lead = layout === 'pip' || state.audio < 0 ? 0 : state.audio;
  return { ...state, lead, promote, place, cancelPick, layout, setLayout, limit, max, available: available && (state.on || max >= 2), toggle, exit, add, setAudio, remove };
}
