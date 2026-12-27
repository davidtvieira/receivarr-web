import { useCallback, useEffect, useRef, useState } from 'react';
import { config } from '../../../lib/config.js';
import { hlsUrl } from '../../../lib/dispatcharr/urls.js';
import { notify, notifyError } from '../../../lib/notify.js';

const SDK = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';

let sdk = null;   // one load per page
const loadSdk = () => sdk || (sdk = new Promise((resolve) => {
  window.__onGCastApiAvailable = (ok) => resolve(!!ok && !!window.cast?.framework);
  const s = document.createElement('script'); s.src = SDK; s.async = true; s.onerror = () => resolve(false);
  document.head.appendChild(s);
}));

const absolute = (u) => { try { return new URL(u, config.cast.baseUrl || location.href).href; } catch { return ''; } };

/**
 * Chromecast (Chrome only). The TV pulls the channel's HLS stream itself, so the address in the cast request has to be one the TV
 * can reach (CAST_BASE_URL). While casting, local playback is stopped, which also frees this account's provider connection.
 */
export function useCast({ channel, replay, cred }) {
  const [st, setSt] = useState({ available: false, connected: false, device: '' });
  const ctx = useRef(null);

  useEffect(() => {
    if (!config.cast.enabled || !window.chrome || !window.isSecureContext) return undefined;   // the Cast SDK needs Chrome and HTTPS
    let dead = false, offs = [];
    loadSdk().then((ok) => {
      if (!ok || dead) return;
      const c = window.cast.framework.CastContext.getInstance();
      c.setOptions({ receiverApplicationId: window.chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID, autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
      ctx.current = c;
      let was = false;
      const sync = () => {
        const cs = c.getCastState(), session = c.getCurrentSession();
        const connected = cs === 'CONNECTED', device = session?.getCastDevice?.().friendlyName || '';
        if (connected !== was) notify(connected ? 'Casting to ' + (device || 'the TV') : 'Stopped casting');
        was = connected;
        setSt({ available: cs !== 'NO_DEVICES_AVAILABLE', connected, device });
      };
      const types = [window.cast.framework.CastContextEventType.CAST_STATE_CHANGED, window.cast.framework.CastContextEventType.SESSION_STATE_CHANGED];
      for (const t of types) { c.addEventListener(t, sync); offs.push(() => c.removeEventListener(t, sync)); }
      sync();
    });
    return () => { dead = true; offs.forEach((f) => f()); };
  }, []);

  // Connected: send the current channel, and again whenever another one is picked. Catch-up replays aren't cast.
  useEffect(() => {
    const c = ctx.current, session = st.connected && c?.getCurrentSession();
    if (!session || !channel || replay) return;
    const url = absolute(hlsUrl(cred, channel.id).replace(location.origin, ''));
    const info = new window.chrome.cast.media.MediaInfo(url, 'application/x-mpegURL');
    info.streamType = window.chrome.cast.media.StreamType.LIVE;
    info.metadata = new window.chrome.cast.media.GenericMediaMetadata();
    info.metadata.title = channel.name;
    if (channel.icon) info.metadata.images = [new window.chrome.cast.Image(absolute(channel.icon))];
    const req = new window.chrome.cast.media.LoadRequest(info); req.autoplay = true;
    session.loadMedia(req).catch((e) => { console.warn('cast load failed', e); console.warn('cast', e); notifyError(`Couldn’t play ${channel.name} on the TV`); });
  }, [st.connected, channel?.id, replay?.s]);   // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = useCallback(() => {
    const c = ctx.current; if (!c) return;
    if (c.getCurrentSession()) c.endCurrentSession(true);
    else c.requestSession().catch((e) => { if (e !== 'cancel' && e?.code !== 'cancel') { console.warn('cast', e); notifyError('Couldn’t connect to the TV'); } });
  }, []);

  return { ...st, toggle };
}

/** AirPlay (Safari). Needs a plain native stream on the <video>, which usePlayback arranges on Safari. */
export function useAirPlay(videoRef) {
  const supported = config.cast.enabled && typeof window !== 'undefined' && !!window.WebKitPlaybackTargetAvailabilityEvent;
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const v = videoRef.current;
    if (!supported || !v) return undefined;
    const on = (e) => setAvailable(e.availability === 'available');
    v.addEventListener('webkitplaybacktargetavailabilitychanged', on);
    return () => v.removeEventListener('webkitplaybacktargetavailabilitychanged', on);
  }, [supported, videoRef, videoRef.current]);   // the element can change (session.js)
  return { supported, available, show: () => videoRef.current?.webkitShowPlaybackTargetPicker?.() };
}
