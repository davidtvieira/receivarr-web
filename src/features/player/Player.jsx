import { copyText } from '../../lib/clipboard.js';
import { MiniPlayer, RefreshIcon } from '../../components/ui/Icons.jsx';
import { usePref } from '../../lib/prefs.js';
import { onNow } from '../../lib/programmes.js';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, useLayoutEffect } from 'react';
import { makeVideo } from './playback/session.js';
import Button from '../../components/ui/Button.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { config } from '../../lib/config.js';
import CenterControls from './CenterControls.jsx';
import DeinterlaceCanvas from './DeinterlaceCanvas.jsx';
import PlayerControls from './PlayerControls.jsx';
import PlayerInfo, { streamLine } from './PlayerInfo.jsx';
import SeekBar, { ProgrammeBar } from './SeekBar.jsx';
import { useAudio } from './hooks/useAudio.js';
import { useAirPlay, useCast } from './hooks/useCast.js';
import { useDebugEvents, useDebugStats, useServerStats } from './hooks/useDebugStats.js';
import { useFullscreen, useIsFullscreen } from './hooks/useFullscreen.js';
import { currentOrientation, lastLockError, orientationLockable, rotate } from '../../lib/orientation.js';
import { useMediaSession } from './hooks/useMediaSession.js';
import { useOverlay } from './hooks/useOverlay.js';
import { usePictureInPicture } from './hooks/usePictureInPicture.js';
import { usePictureSize } from './hooks/usePictureSize.js';
import { useTimeshift } from './hooks/useTimeshift.js';
import { bufferedRanges, clampToBuffer } from './playback/localRewind.js';
import { useWakeLock } from './hooks/useWakeLock.js';
import { useStreamInfo } from './hooks/useStreamInfo.js';
import { usePlayback } from './playback/usePlayback.js';
import './Player.css';

// The programme on screen, and how long it has left from there.
function NowPlaying({ prog, at }) {
  if (!prog) return null;
  const m = Math.max(0, Math.ceil((prog.e - at) / 60000));
  return <div className="controls__prog"><b>{prog.title}</b><span>{m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min left` : `${m} min left`}</span></div>;
}

/**
 * One channel on screen: the <video>, the overlays drawn over it (info, big buttons, controls) and everything that goes with
 * playing it (cast, media keys, wake lock, rewind). The behaviours live in ./hooks and ./playback; this puts them together.
 */
// A final message over the video: the plain part first, the technical reason "(…)" smaller under it.
function Note({ text }) {
  const at = text.indexOf(' (');
  const main = at > 0 ? text.slice(0, at) + '.' : text, why = at > 0 ? text.slice(at + 2).replace(/\)\.?$/, '') : '';
  return <p className="player__note">{main}{why && <small>{why}</small>}</p>;
}

const Player = forwardRef(function Player({ deint, vdeint, dint, forceMuted, onPrev, onNext, channel, replay, cred, progs, now, isFav, onToggleFav, onBackToLive, onSeek, onMini, mini, soundCtl, onFullscreenOverride, extra, num, onClose }, ref) {
  // extra: one more Multiview screen. The same player, live only: no catch-up, cast, media keys or channel zapping (those
  // stay with the main player), never the server's deinterlacer, and it retries on its own when it gives up. num: its
  // number (also on its logo in the channel panel). onClose: an X in the control bar that takes it out of Multiview.
  const source = useStreamInfo(cred, channel, replay?.rewound ? null : replay);   // a rewind is still this channel   // Dispatcharr's details of the source (needs a web login)
  const video = useRef(null), box = useRef(null), slot = useRef(null);
  // The <video> is made by hand and kept across channel changes.
  const [vel, setVel] = useState(null);
  useLayoutEffect(() => {
    const v = makeVideo('player__video'); v.setAttribute('x-webkit-airplay', 'allow');
    slot.current.appendChild(v); video.current = v; setVel(v);
  }, []);
  const [paused, setPaused] = useState(true);
  const [played, setPlayed] = useState(0);   // seconds into the current replay
  useEffect(() => { setPlayed(0); }, [channel?.id, replay?.s]);

  // what is shown, and how
  const overlay = useOverlay(channel?.id);
  const picture = usePictureSize(cred.u);
  const audio = useAudio(video, cred.u, forceMuted, vel);
  const toggleBoxFullscreen = useFullscreen(box);
  // Multiview: fullscreen is the whole Multiview (its button is in the top bar, so the player shows none; F still works),
  // and the sound is the grid's (soundCtl).
  const toggleFullscreen = onFullscreenOverride || toggleBoxFullscreen;
  const toggleMute = soundCtl ? soundCtl.toggle : audio.toggleMute;
  // Multiview: turning up a muted tile's volume makes it the one heard (the others go quiet), no unmute first.
  const takeSound = () => { if (soundCtl?.muted) soundCtl.toggle(); };
  const setVolume = (x) => { if (x > 0) takeSound(); audio.setVolume(x); };
  const volumeBy = (d) => { if (d > 0) takeSound(); audio.volumeBy(d); };
  const isFullscreen = useIsFullscreen(box);
  // Rotate button: fullscreen on a touch screen whose browser can lock the orientation (Android Chrome)
  const canRotate = isFullscreen && orientationLockable() && matchMedia('(pointer: coarse)').matches;
  const pip = usePictureInPicture(video, mini);
  const debug = useDebugStats(video, channel?.id + ':' + (replay?.s || ''));
  const [shaderOn, setShaderOn] = useState(false);   // the browser deinterlacer is drawing right now (debug mode shows it)

  // casting stops the local stream; the rest follows what is playing
  const cast = useCast({ channel: extra ? null : channel, replay, cred });
  const airplay = useAirPlay(video);
  const casting = cast.connected && !replay ? (cast.device || true) : false;
  const { status, info, tracks, selectTrack, serverFull, restart, base } = usePlayback({ videoRef: video, channel, replay, cred, deint, casting });
  useEffect(() => { if (video.current) video.current.dataset.noKeep = extra ? '1' : ''; });
  useEffect(() => {   // the <video>'s own events
    if (!vel) return undefined;
    const play = () => setPaused(false), pause = () => setPaused(true), time = () => replay && setPlayed(base.current.s + vel.currentTime);
    vel.addEventListener('play', play); vel.addEventListener('pause', pause); vel.addEventListener('timeupdate', time);
    setPaused(vel.paused);
    return () => { vel.removeEventListener('play', play); vel.removeEventListener('pause', pause); vel.removeEventListener('timeupdate', time); };
  }, [vel, !!replay]);   // eslint-disable-line react-hooks/exhaustive-deps
  // The end of a rewind: what the provider had when it was asked for. On from there, or live when that is where it got to.
  const ended = useRef(null);
  ended.current = () => {
    if (!replay?.rewound) return;
    const at = replay.s + (base.current.s + vel.currentTime) * 1000;
    if (Date.now() - at > 120e3 && vel.currentTime > 60) onSeek(Math.floor(at / 60000) * 60000); else onBackToLive();
  };
  useEffect(() => {
    if (!vel) return undefined;
    const on = () => ended.current();
    vel.addEventListener('ended', on);
    return () => vel.removeEventListener('ended', on);
  }, [vel]);
  const debugEvents = useDebugEvents(status);
  const serverStats = useServerStats();
  useWakeLock(!!channel && !paused && !casting);
  useMediaSession({ videoRef: video, channel: extra ? null : channel, replay, progs, now, paused, onPrev, onNext });
  const shift = useTimeshift({ video, channel: extra ? null : channel, replay, played, progs });
  useEffect(() => {   // extra screens: a stream that gave up tries again on its own
    if (!extra || !status.failed) return undefined;
    const t = setTimeout(restart, 15000);
    return () => clearTimeout(t);
  }, [extra, status, restart]);

  const past = !!replay && !replay.rewound;   // a past programme, opened from the guide
  const togglePlay = () => (video.current.paused ? video.current.play() : video.current.pause());
  const commitSeek = (to) => {
    const t = Math.floor(to / 60000) * 60000, back = (shift.max - to) / 1000;
    const inBand = shift.heldFrom != null && to >= shift.heldFrom - 5000;   // the clock moves on while dragging
    shift.setDrag(null);
    const v = video.current;
    // Local rewind: what is held here is moved to at once, without asking the provider.
    if (shift.local && v.buffered.length) {
      if (back < 3) { jumpToEdge(); return; }
      if (inBand || shift.localOnly) { v.currentTime = clampToBuffer(bufferedRanges(v), v.buffered.end(v.buffered.length - 1) - shift.base - back); return; }
    }
    if (back >= 15 && shift.max - t >= 30000) onSeek(t);
    else if (replay) onBackToLive(); else jumpToEdge();   // live already: nothing to open again
  };

  // Rewind / forward by the step from Settings: inside what is already downloaded it just moves there; further, through
  // catch-up, which starts on whole minutes (so towards the side asked for). Past "now" means live.
  const step = usePref('rewindStep');
  const seekBy = (seconds) => {
    if (!shift.canRewind) return;
    const v = video.current, b = v.buffered, to = v.currentTime + seconds;
    for (let i = 0; i < b.length; i++) if (to >= b.start(i) && to <= b.end(i) - 0.5) { v.currentTime = to; return; }
    if (shift.localOnly) { if (seconds > 0) jumpToEdge(); else if (b.length) v.currentTime = clampToBuffer(bufferedRanges(v), to); return; }
    const t = (seconds < 0 ? Math.floor : Math.ceil)((shift.pos + seconds * 1000) / 60000) * 60000;
    if (t >= shift.max - 30000) { if (replay) onBackToLive(); } else onSeek(Math.max(t, shift.min));
  };

  // What the keyboard shortcuts can do.
  useImperativeHandle(ref, () => ({
    togglePlay: () => channel && togglePlay(),
    toggleMute, volumeBy, fullscreen: toggleFullscreen, pip: pip.toggle, cycleFit: picture.cycle,
    skip: (dir) => seekBy(dir * step),
    liveEdge: () => { if (!replay) jumpToEdge(); },
  }));

  // debug mode: which engine, where the stream comes from (and why), and whether deinterlacing is really running
  const viaServer = deint && !serverFull;
  const browserDeint = vdeint || (deint && serverFull);   // the server had no room for this channel: deinterlace here instead
  const how = [
    replay || viaServer || config.player.format !== 'hls' ? 'mpegts' : 'hls',
    'source: ' + (viaServer ? 'server ffmpeg (shared per channel)' : serverFull ? `direct (server ${serverFull})` : 'direct'),
    'deinterlace: ' + (viaServer ? 'server ffmpeg' : browserDeint ? (shaderOn ? 'browser shader, active' : 'browser shader, idle (progressive)') : 'off'),
  ].join(' · ');
  // While a channel loads (or buffers) the video is not playing yet, but that is not "paused": the spinner is in the middle,
  // so the big play button stays hidden and the overlay doesn't stick as if the viewer had paused.
  const waiting = status.kind === 'loading' || status.kind === 'buffering';
  const classes = ['player', channel && 'has-channel', paused && !waiting && 'is-paused', waiting && 'is-loading', status.kind === 'loading' && 'is-starting', overlay.peek && 'is-peek', overlay.hover && 'is-hover', casting && 'is-casting', pip.active && 'is-pip', 'fit-' + picture.fit, status.kind === 'message' && 'is-message'];
  // LIVE pressed while already live: skip towards the newest moment already downloaded, keeping START_BUFFER_MS of it in
  // hand (the same cushion a channel starts with), so it doesn't stall at once.
  const jumpToEdge = () => {
    const v = video.current, b = v?.buffered;
    if (!b?.length) return;
    const edge = b.end(b.length - 1) - Math.max(0.3, config.player.startBufferMs / 1000);
    if (edge - v.currentTime > 0.5) v.currentTime = edge;
    if (v.paused) v.play().catch(() => {});
  };

  return (
    <div className={classes.filter(Boolean).join(' ')} ref={box} {...overlay.handlers}
      onDoubleClick={(e) => { if (!e.target.closest("button, input, a, [role=menu], .trackmenu")) toggleFullscreen(); }}>
      <div ref={slot} className="player__vslot" />
      {browserDeint && vel && <DeinterlaceCanvas key={vel.dataset.k || (vel.dataset.k = Math.random())} video={video} onActive={setShaderOn} />}
      {pip.active && (
        <div className="player__pip">
          <span>Playing in picture-in-picture</span>
          <Button onClick={pip.toggle} icon={<MiniPlayer size={16} />}>Bring it back</Button>
        </div>
      )}

      {debug && (() => {
        const lines = [
          debug.line,
          [debug.start, debug.fill, replay ? 'catch-up, ' + shift.behind + ' min behind live' : 'at live'].filter(Boolean).join(' · '),
          [how, streamLine(info)].filter(Boolean).join(' · '),
          serverStats,
          'screen: ' + currentOrientation() + (isFullscreen ? ' · fullscreen' : '') + ' · lock: ' + (lastLockError() || 'ok'),
          ...debugEvents.map((e) => '! ' + e),
        ].filter(Boolean);
        const copy = () => copyText([channel ? 'channel: ' + channel.name + ' (' + channel.id + ')' : '', navigator.userAgent, ...lines].filter(Boolean).join('\n'));
        return (
          <div className="player__debug">
            {lines.map((l, i) => <div key={i} className={l.startsWith('! ') ? 'is-event' : undefined}>{l}</div>)}
            <button type="button" className="player__debug-copy" onClick={(e) => { e.stopPropagation(); copy(); e.currentTarget.textContent = 'copied'; }}>copy</button>
          </div>
        );
      })()}
      {channel && <PlayerInfo num={num} channel={channel} replay={replay} info={info} source={source} onLiveEdge={jumpToEdge} rewoundAt={replay?.rewound || shift.lag ? shift.pos : null} />}

      <div className="player__status">
        {status.kind === 'idle' && !channel && <p className="player__note">Pick a channel from the guide.</p>}
        {waiting && <div className="player__wait"><Spinner size={56} /></div>}
        {status.kind === 'message' && (
          <div className="player__problem">
            <Note text={status.text} />
            {status.failed && <Button variant="action" onClick={restart} icon={<RefreshIcon size={16} />}>Try again</Button>}
          </div>
        )}
      </div>

      {channel && !casting && <CenterControls paused={paused} onTogglePlay={togglePlay} onPrev={onPrev} onNext={onNext}
        step={step} onRewind={shift.canRewind ? () => seekBy(-step) : null} onForward={shift.canRewind && (replay || shift.lag) ? () => seekBy(step) : null} />}

      <PlayerControls paused={paused} muted={soundCtl ? soundCtl.muted : audio.muted} volume={audio.volume} onTogglePlay={togglePlay} onToggleMute={toggleMute}
        onVolume={(e) => setVolume(+e.target.value)} onPip={pip.toggle} onMini={onMini && !isFullscreen ? onMini : null} onFullscreen={onFullscreenOverride ? null : toggleFullscreen} onRotate={canRotate ? rotate : null} cast={extra ? null : cast} airplay={extra ? null : airplay} onClose={onClose}
        isFav={isFav} onToggleFav={channel ? onToggleFav : null} fit={picture.fit} onFit={picture.cycle} tracks={tracks} onTrack={selectTrack}
        dint={channel ? dint : null} behind={!!channel && (!!replay || shift.lag > 0)} onLive={replay ? onBackToLive : jumpToEdge}>
        {channel && isFullscreen && <NowPlaying prog={onNow(progs || [], shift.pos)} at={shift.pos} />}
        {shift.canRewind && <SeekBar bar={shift.bar} live={shift.max} thumb={shift.pos} behind={shift.behind} past={past} dragging={shift.drag != null} onDrag={shift.setDrag} onCommit={commitSeek} />}
        {channel && !extra && !shift.canRewind && shift.bar.programme && <ProgrammeBar bar={shift.bar} at={shift.pos} live={shift.max} past={past} />}
      </PlayerControls>
    </div>
  );
});

export default Player;
