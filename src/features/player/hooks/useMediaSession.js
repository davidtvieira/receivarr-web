import { useEffect, useRef } from 'react';

// Lock-screen and notification controls: what is playing, play / pause and previous / next channel.
export function useMediaSession({ videoRef, channel, replay, progs, now, paused, onPrev, onNext }) {
  const zap = useRef({}); zap.current = { onPrev, onNext };
  const at = replay ? replay.s : now;
  const curProg = (progs || []).find((p) => p.s <= at && at < p.e);
  const title = (replay && !replay.rewound && replay.title) || curProg?.title || channel?.name || '';

  useEffect(() => {   // what is playing
    const ms = navigator.mediaSession;
    if (!ms || typeof MediaMetadata === 'undefined') return;
    if (!channel) { ms.metadata = null; return; }
    let art = '';
    try { art = channel.icon ? new URL(channel.icon, location.href).href : ''; } catch { /* no artwork */ }
    ms.metadata = new MediaMetadata({ title, artist: channel.name, album: replay ? 'Replay' : 'Live', artwork: art ? [{ src: art, sizes: '512x512' }] : [] });
  }, [channel?.id, title, !!replay]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (navigator.mediaSession) navigator.mediaSession.playbackState = !channel ? 'none' : paused ? 'paused' : 'playing'; }, [paused, channel?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {   // the buttons
    const ms = navigator.mediaSession;
    if (!ms) return undefined;
    const set = (a, f) => { try { ms.setActionHandler(a, f); } catch { /* not supported here */ } };
    set('play', () => videoRef.current?.play()); set('pause', () => videoRef.current?.pause());
    set('previoustrack', onPrev ? () => zap.current.onPrev?.() : null);
    set('nexttrack', onNext ? () => zap.current.onNext?.() : null);
    return () => ['play', 'pause', 'previoustrack', 'nexttrack'].forEach((a) => set(a, null));
  }, [!!onPrev, !!onNext]);   // eslint-disable-line react-hooks/exhaustive-deps
}
