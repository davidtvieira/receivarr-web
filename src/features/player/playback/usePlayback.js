import { useCallback, useEffect, useRef, useState } from 'react';
import { notify } from '../../../lib/notify.js';
import { startSession } from './session.js';

export { limitMessage } from './session.js';

/**
 * Plays `channel` (live, or a catch-up `replay`) on the <video> in `videoRef`, and reports how it is going.
 * The stream itself (engine choice, retries, the freeze watchdog, hanging up) is a session, see ./session.js; this hook starts one
 * per channel and stops it when the channel changes.
 *   engines: mpegts.js (default) · hls.js (PLAYER=hls) · the browser itself (Safari, which AirPlay needs)
 *   status.kind: 'idle' | 'loading' (spinner) | 'buffering' (stall mid-stream) | 'playing' | 'message' (text)
 *   info: what the stream really is (size, fps, codecs, live bitrate); tracks / selectTrack: audio and subtitles, when the engine has them
 *   casting: a TV plays it, so nothing is pulled here
 *   deint: through the server's ffmpeg deinterlacer (/tc/, DEINTERLACE_SERVER), one shared encode per channel
 *   base: a ref, { s }: a replay's stream begins this many seconds into it (not 0 once it had to start again)
 *   restart(): start the stream again from scratch (a Retry button, or a tile retrying on its own)
 *   status.failed: the message is a failure (gave up), not a note such as "Press play to start"
 *   serverFull: deint was asked for but this channel plays straight from Dispatcharr, deinterlaced on this device instead:
 *     'full' (the server already converts as many channels as it may) or 'failed' (its stream through the server failed).
 *     It holds until this channel is started again (another channel, Retry, a page reload), which tries the server first.
 */
export function usePlayback({ videoRef, channel, replay, cred, deint, casting }) {
  const [status, setStatus] = useState({ kind: channel ? 'loading' : 'idle' });
  const [info, setInfo] = useState(null);
  const [tracks, setTracks] = useState({ audio: [], text: [] });
  const [serverFull, setServerFull] = useState(false);
  const trackControls = useRef(null);
  const started = useRef(false);   // playback has begun: only a stall after that counts as "buffering"
  const tries = useRef(0);
  const base = useRef({ of: '', s: 0 });
  const [attempt, setAttempt] = useState(0);
  const restart = useCallback(() => setAttempt((a) => a + 1), []);

  useEffect(() => {
    const of = channel ? channel.id + ':' + (replay?.s || '') : '';
    if (base.current.of !== of) base.current = { of, s: 0 };
    if (casting) { setStatus({ kind: 'message', text: 'Casting to ' + (casting === true ? 'the TV' : casting) + '…' }); return undefined; }   // the TV plays it; stop pulling the stream here
    if (!channel) { setStatus({ kind: 'idle' }); return undefined; }
    const io = { setStatus, setInfo, setTracks, setServerFull, started, tries, trackControls, base };
    const s = startSession({ v: videoRef.current, channel, replay, cred, deint, io });
    return () => s.stop();
  }, [channel?.id, replay?.s, cred.u, cred.p, deint, casting, attempt]);   // eslint-disable-line react-hooks/exhaustive-deps

  const selectTrack = (kind, id) => {
    trackControls.current?.[kind]?.(id);
    const label = tracks[kind]?.find((t) => t.id === id)?.label;
    notify(kind === 'audio' ? 'Audio: ' + (label || id) : id === -1 ? 'Subtitles off' : 'Subtitles: ' + (label || id));
  };
  return { status, events: {}, info, tracks, selectTrack, serverFull, restart, base };
}
