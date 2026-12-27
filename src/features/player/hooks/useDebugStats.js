import { useEffect, useRef, useState } from 'react';
import { config } from '../../../lib/config.js';

// Debug mode comes from DEBUG in the server's .env (config is loaded before the app renders).
export const isDebug = () => config.debug;

// Playback health for the debug overlay: buffer, dropped frames, stalls, time to first frame, download speed vs bitrate.
export function useDebugStats(videoRef, key) {
  const [s, setS] = useState(null);
  useEffect(() => {
    if (!isDebug()) return undefined;
    const v = videoRef.current; if (!v) return undefined;
    const t0 = performance.now();
    let stalls = 0, ttff = null, base = { total: 0, dropped: 0 }, lastEnd = 0, lastT = performance.now();
    const onWait = () => { if (ttff != null) stalls++; };
    const onPlaying = () => { if (ttff == null) ttff = (performance.now() - t0) / 1000; };
    v.addEventListener('waiting', onWait); v.addEventListener('playing', onPlaying);
    const q0 = v.getVideoPlaybackQuality?.(); if (q0) base = { total: q0.totalVideoFrames, dropped: q0.droppedVideoFrames };
    const t = setInterval(() => {
      const q = v.getVideoPlaybackQuality?.();
      const b = v.buffered, end = b.length ? b.end(b.length - 1) : 0, ahead = end ? end - v.currentTime : 0;
      const now = performance.now(), fill = (end - lastEnd) / ((now - lastT) / 1000);   // seconds of media arriving per second
      lastEnd = end; lastT = now;
      setS({
        line: `buffer ${ahead.toFixed(1)}s · dropped ${q ? q.droppedVideoFrames - base.dropped : '?'}/${q ? q.totalVideoFrames - base.total : '?'} · stalls ${stalls} · ${v.videoWidth}x${v.videoHeight} · rate ${v.playbackRate.toFixed(2)}`,
        start: ttff == null ? 'starting… ' + ((now - t0) / 1000).toFixed(1) + 's' : 'first frame ' + ttff.toFixed(1) + 's',
        fill: end && isFinite(fill) ? 'download ' + fill.toFixed(2) + '× realtime' + (fill < 0.95 ? ' (slower than the stream!)' : '') : '',
      });
    }, 1000);
    return () => { clearInterval(t); v.removeEventListener('waiting', onWait); v.removeEventListener('playing', onPlaying); setS(null); };
  }, [videoRef, videoRef.current, key]);   // eslint-disable-line react-hooks/exhaustive-deps
  return s;
}

// The last few problems (hiccups, errors, buffering) with their times.
export function useDebugEvents(status) {
  const list = useRef([]);
  const [, bump] = useState(0);
  useEffect(() => {
    if (!isDebug() || (status.kind !== 'message' && status.kind !== 'buffering')) return;
    const text = status.kind === 'buffering' ? 'buffering' : status.text;
    const time = new Date().toTimeString().slice(0, 8);
    list.current = [...list.current, time + ' ' + text].slice(-4);
    bump((n) => n + 1);
  }, [status]);
  return list.current;
}

// Server side: ffmpeg streams running and CPU load, every 5 s.
export function useServerStats() {
  const [s, setS] = useState(null);
  useEffect(() => {
    if (!isDebug()) return undefined;
    const get = () => fetch('/debug.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then(setS).catch(() => setS(null));
    get(); const t = setInterval(get, 5000);
    return () => clearInterval(t);
  }, []);
  return s && `server: ffmpeg ${s.ffmpeg}/${s.ffmpegMax} channels, ${s.ffmpegViewers} viewers · load ${s.load.toFixed(2)} on ${s.cpus} CPUs · memory ${s.mem}%`;
}
