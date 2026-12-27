import { useEffect, useState } from 'react';
import { apiFetch, apiSession } from '../../../lib/dispatcharr/apiSession.js';

// Dispatcharr's own stream details for the channel on screen (server/streaminfo.mjs), for viewers with a Dispatcharr
// web login. Asked when the channel changes, then again while it plays so a switch to a backup source (Dispatcharr's
// failover) shows: every 5 s for admins (Dispatcharr's live status), every 15 s for others (they see a switch only once
// Dispatcharr has probed the new source). Dispatcharr sends no event on a switch, so asking is the only way.
export function useStreamInfo(cred, channel, replay) {
  const [info, setInfo] = useState(null);
  const id = !replay && channel ? channel.id : null;
  useEffect(() => {
    setInfo(null);
    if (!id || !cred) return undefined;
    let live = true;
    const ask = async () => {
      if (!(await apiSession(cred)).token) return;   // no web login: nothing to show
      const r = await apiFetch(cred, '/stream-info?ch=' + id).catch(() => null);
      const j = r?.ok ? await r.json() : null;
      if (live && j?.known) setInfo(j);
    };
    let every = null;
    ask();
    apiSession(cred).then((s) => { if (live && s.token) every = setInterval(ask, s.level >= 10 ? 5000 : 15000); });
    return () => { live = false; clearInterval(every); };
  }, [cred, id]);
  return info;
}

const NAMES = { h264: 'H.264', hevc: 'H.265', h265: 'H.265', mpeg2video: 'MPEG-2', av1: 'AV1', aac: 'AAC', ac3: 'AC-3', eac3: 'E-AC-3', mp2: 'MP2', mp3: 'MP3' };
// ["1080p", "25 fps", "H.264", "MP2 stereo", "4.4 Mbps"]: one pill each in the player.
export function sourceParts(s) {
  if (!s) return [];
  const parts = [];
  if (s.height) parts.push(s.height + 'p');
  if (s.fps) parts.push(Math.round(s.fps) + ' fps');
  if (s.video) parts.push(NAMES[s.video] || s.video.toUpperCase());
  if (s.audio) parts.push([NAMES[s.audio] || s.audio.toUpperCase(), s.channels].filter(Boolean).join(' '));
  if (s.kbps) parts.push(s.kbps >= 1000 ? (s.kbps / 1000).toFixed(1) + ' Mbps' : s.kbps + ' kbps');
  return parts;
}
