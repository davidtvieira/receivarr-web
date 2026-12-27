import { useEffect, useState } from 'react';
import { config } from '../../../lib/config.js';
import { usePref } from '../../../lib/prefs.js';
import { trackLive } from '../playback/localRewind.js';

/**
 * Scrub-bar maths. Going back in time = starting the provider's catch-up stream at that wall-clock time,
 * so the bar covers [now - window, now]; live sits at the right end. What this browser holds (local rewind) is used first
 * where it reaches; the viewer sees one rewind, whichever it is.
 */
export function useTimeshift({ video, channel, replay, played }) {
  const keep = usePref('localRewind');
  const [held, setHeld] = useState(null);         // local rewind: seconds behind the newest picture, and held before this one
  const [clock, setClock] = useState(Date.now);   // the live edge
  const [drag, setDrag] = useState(null);         // wall-clock ms while the thumb is being dragged
  useEffect(() => { const t = setInterval(() => setClock(Date.now()), 5000); return () => clearInterval(t); }, []);
  useEffect(() => { setDrag(null); }, [channel?.id, replay?.s]);

  // Local rewind (Settings): what this browser holds of the live stream, read once a second.
  const local = !!keep && !!channel && !replay;
  useEffect(() => {
    setHeld(null);
    if (!local) return undefined;
    let live = null;
    const read = () => {
      const v = video.current, b = v?.buffered;
      if (!b?.length) { live = null; setHeld(null); return; }   // starting or starting again: nothing held
      live = trackLive(live, { time: v.currentTime, end: b.end(b.length - 1), paused: v.paused });
      setClock(Date.now());
      setHeld({ lag: live.lag, base: live.base, back: Math.max(0, v.currentTime - b.start(0)) });
    };
    const t = setInterval(read, 1000);
    return () => clearInterval(t);
  }, [local, channel?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const archive = config.catchup && !!channel && channel.archiveDays > 0;
  const localOnly = local && !archive;   // no provider archive: the bar covers what is held here
  const canRewind = archive || localOnly;
  const lag = local && held ? held.lag : 0;   // seconds behind live
  const windowMs = archive ? Math.min(channel.archiveDays * 86400e3, config.player.rewindHours * 3600e3)
    : localOnly ? Math.max(keep, held ? held.lag + held.back : 0) * 1000 : 0;   // the length chosen, filling up
  const kept = local && held ? (held.lag + held.back) * 1000 : 0;
  const max = clock, min = clock - windowMs;
  const heldFrom = kept ? max - kept : null;   // from here on, this browser has the picture itself
  const pos = drag ?? (replay ? Math.min(replay.s + played * 1000, max) : max - lag * 1000);
  const behind = lag && drag == null ? Math.max(1, Math.round(lag / 60)) : Math.round((max - pos) / 60000);
  return { canRewind, localOnly, local, lag, base: held?.base || 0, heldFrom, min, max, pos, behind, drag, setDrag };
}
