import { useCallback, useMemo, useRef, useState } from 'react';
import { useMultiview } from './useMultiview.js';
import { fmt } from '../lib/format.js';
import { notify, notifyError } from '../lib/notify.js';
import { checkLimit } from '../features/player/playback/session.js';
import { unlock } from '../lib/parental.js';

/**
 * What is selected in the guide, what is playing, and Multiview: the one place that decides what picking a channel means.
 * Nothing is selected on load: pick a channel first.
 */
export function useViewing({ cred, channels, recents, filter, recording }) {
  const [selId, setSelId] = useState('');                           // the guide highlight and the "up next" channel
  const [play, setPlay] = useState({ id: null, replay: null });     // replay: the programme or moment being watched from the archive
  const byId = useMemo(() => new Map(channels.map((c) => [c.id, c])), [channels]);

  const mv = useMultiview({
    cred, playId: play.id, recording,
    onLeave: (keep) => { setPlay({ id: keep, replay: null }); if (keep) setSelId(keep); },
  });
  const mvOn = useRef(mv.on); mvOn.current = mv.on;
  const mvFull = useRef(false); mvFull.current = mv.on && mv.tiles.length >= mv.max;
  const visibleIds = useRef(new Set()); visibleIds.current = new Set(filter.visible.map((c) => c.id));

  const pick = useCallback((c, replay = null) => {
    document.activeElement?.blur?.();   // so Space doesn't re-activate the clicked item
    setSelId(c.id);
    if (mvOn.current) mv.add(c.id); else setPlay({ id: c.id, replay });
    if (replay && !mvOn.current) notify(`Replay: ${replay.title || c.name} from ${fmt(replay.s)}`, { ms: 2500 });
    recents.add(c.id);
    if (!visibleIds.current.has(c.id)) filter.reset();   // picked from outside the current filter (recents, number keys): show it
  }, [recents.add, mv.add]);   // eslint-disable-line react-hooks/exhaustive-deps

  // At the stream limit nothing opens: a toast says so. Channels already playing here need no check, and nor does one picked
  // for a Multiview with every screen taken: it can only take one of their places.
  const playRef = useRef(null);
  const check = useCallback(async (c) => {
    if (c.id === playRef.current) return true;
    if (!(await unlock(c))) return false;
    if (mvFull.current) return true;
    const m = await checkLimit(cred, c, playRef.current ? 1 : 0);
    if (m) notifyError(`${c.name}: no free stream`);
    return !m;
  }, [cred]);
  const pickChecked = useCallback(async (c, replay = null) => { if (await check(c)) pick(c, replay); }, [check, pick]);

  // Previous / next channel (player arrows, lock screen): steps through the channels shown in the list, wrapping round.
  const zapState = useRef({});
  const playing = byId.get(mv.on ? mv.tiles[0] : play.id) || null;   // the channel the normal player carries
  playRef.current = mv.on ? null : play.id;
  zapState.current = { visible: filter.visible, cur: playing?.id || selId };
  const zap = useCallback((dir) => {
    const { visible, cur } = zapState.current;
    if (!visible.length) return;
    const i = visible.findIndex((c) => c.id === cur);
    pickChecked(visible[i < 0 ? (dir > 0 ? 0 : visible.length - 1) : (i + dir + visible.length) % visible.length]);
  }, [pickChecked]);

  const stop = useCallback(() => setPlay({ id: null, replay: null }), []);   // the mini player's close button
  const backToLive = useCallback(() => { setPlay((p) => ({ ...p, replay: null })); }, []);
  const seekTo = useCallback((t) => { setPlay((p) => ({ ...p, replay: { s: t, e: Math.min(Date.now(), t + 6 * 3600e3), title: 'Rewound', rewound: true } })); }, []);

  return { byId, selId, sel: byId.get(selId) || null, play, playing, replay: mv.on ? null : play.replay, mv, pick: pickChecked, pickNow: pick, check, zap, stop, backToLive, seekTo };
}
