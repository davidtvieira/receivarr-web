import { useEffect, useState } from 'react';
import { userLS } from '../../../lib/storage.js';
import { notify } from '../../../lib/notify.js';

// Volume (remembered per user) and mute for the <video>. `forceMuted`: another Multiview tile has the sound.
export function useAudio(videoRef, user, forceMuted, el) {   // el: the <video> element in use (it can change: session.js)
  const [volume, setVolumeState] = useState(() => userLS(user).get('vol', 1));
  const [muted, setMuted] = useState(false);
  useEffect(() => { if (videoRef.current) videoRef.current.volume = volume; }, [volume, el]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (videoRef.current) videoRef.current.muted = forceMuted ? true : muted; }, [forceMuted, el]);   // eslint-disable-line react-hooks/exhaustive-deps

  const toggleMute = () => { videoRef.current.muted = !videoRef.current.muted; setMuted(videoRef.current.muted); notify(videoRef.current.muted ? 'Muted' : 'Sound on'); };
  const setVolume = (x) => { setVolumeState(x); userLS(user).set('vol', x); videoRef.current.muted = !!forceMuted; setMuted(false); };
  const volumeBy = (d) => { const x = Math.min(1, Math.max(0, Math.round((volume + d) * 100) / 100)); setVolume(x); notify(`Volume ${Math.round(x * 100)}%`); };   // keyboard
  return { volume, muted, toggleMute, setVolume, volumeBy };
}
