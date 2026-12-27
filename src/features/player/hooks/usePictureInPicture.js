import { useEffect, useState } from 'react';
import { notifyError } from '../../../lib/notify.js';

// Picture-in-picture for the <video>: `active` while it is out in its own window, `toggle` to send it out or bring it back.
// blocked: the app's own mini player is showing, so the browser's is off (its button on the video, its menu entry and
// the P key), and a window already out comes back.
export function usePictureInPicture(videoRef, blocked) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return undefined;
    const on = () => setActive(true), off = () => setActive(false);
    v.addEventListener('enterpictureinpicture', on);
    v.addEventListener('leavepictureinpicture', off);
    return () => { v.removeEventListener('enterpictureinpicture', on); v.removeEventListener('leavepictureinpicture', off); };
  }, [videoRef, videoRef.current]);   // the element can change (session.js)
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.toggleAttribute('disablepictureinpicture', !!blocked);
    if (blocked && document.pictureInPictureElement === v) document.exitPictureInPicture().catch(() => {});
  }, [blocked, videoRef, videoRef.current]);
  const toggle = async () => {
    if (blocked) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (videoRef.current.requestPictureInPicture) await videoRef.current.requestPictureInPicture();
      else notifyError('Picture-in-picture not supported');
    } catch (e) { console.warn('picture-in-picture', e); notifyError('Picture-in-picture didn’t start'); }
  };
  return { active, toggle };
}
