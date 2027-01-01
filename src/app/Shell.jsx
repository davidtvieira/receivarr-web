import { useTheme } from '../hooks/useTheme.js';
import { useMiniDock } from './useMiniDock.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../components/ui/Button.jsx';
import { Close } from '../components/ui/Icons.jsx';
import { config } from '../lib/config.js';
import Toast from '../components/ui/Toast.jsx';
import About from '../features/channels/About.jsx';
import UpNext from '../features/channels/UpNext.jsx';
import Explore from '../features/explore/Explore.jsx';
import GuidePage from '../features/guide/GuidePage.jsx';
import ProgrammeModal from '../features/guide/ProgrammeModal.jsx';
import Home from '../features/home/Home.jsx';
import RecordingsPage from '../features/recordings/RecordingsPage.jsx';
import NavRail, { PAGES } from '../features/layout/NavRail.jsx';
import Topbar from '../features/layout/Topbar.jsx';
import MultiviewPick from '../features/multiview/MultiviewPick.jsx';
import MultiView from '../features/multiview/MultiView.jsx';
import Player from '../features/player/Player.jsx';
import SearchPage from '../features/search/SearchPage.jsx';
import ShortcutsModal from '../features/shortcuts/ShortcutsModal.jsx';
import AccountPage from '../features/account/AccountPage.jsx';
import SettingsPage from '../features/settings/SettingsPage.jsx';
import { useShortcuts } from '../features/shortcuts/shortcuts.js';
import { useRemoteNav } from '../features/remote/useRemoteNav.js';
import ChannelPanel from '../features/watch/ChannelPanel.jsx';
import '../features/watch/Watch.css';
import { useChannelFilter } from '../hooks/useChannelFilter.js';
import Spinner from '../components/ui/Spinner.jsx';
import { preloadImages } from '../lib/preload.js';
import { useChannels } from '../hooks/useChannels.js';
import { useDeinterlace } from '../hooks/useDeinterlace.js';
import { useEpg } from '../hooks/useEpg.js';
import { useFavourites } from '../hooks/useFavourites.js';
import { useNow } from '../hooks/useNow.js';
import { useRecents } from '../hooks/useRecents.js';
import { useRecordings } from '../hooks/useRecordings.js';
import { storageState } from '../lib/recordings.js';
import { cache } from '../lib/cache.js';
import { notify, notifyError } from '../lib/notify.js';
import { onNow } from '../lib/programmes.js';
import { useToast } from './useToast.js';
import { useAccountKnown } from './useAccountKnown.js';
import { useViewing } from './useViewing.js';
import { resyncProfile, syncProfile } from '../lib/profile.js';
import LoadingText from './LoadingText.jsx';
import WhatsNew from '../features/settings/WhatsNew.jsx';
import { newsToShow, newsSeen } from '../lib/whatsNew.js';
import RecordingConfirm from '../features/recordings/RecordingConfirm.jsx';
import './Shell.css';
import PinDialog from '../features/parental/PinDialog.jsx';
import { PasswordWarning } from '../features/account/PasswordNotice.jsx';
import ConflictDialog from '../features/recordings/ConflictDialog.jsx';
import { useRecordingConflict } from '../features/recordings/useRecordingConflict.js';

/**
 * The signed-in screen: the nav (rail or bottom tabs), a top bar, and either a page (Home, Guide, Explore (with Favourites), Search)
 * or the watch view. The player is mounted once, below the page slot: picking a channel opens the watch view; going back to a page
 * keeps the channel playing in a mini player in the corner.
 */
export default function Shell({ cred, fresh, onSignOut }) {
  const playerRef = useRef(null), guideRef = useRef(null);
  const now = useNow();

  // data
  const { channels, groups, error, ready: channelsReady, refresh: refreshChannels } = useChannels(cred, onSignOut);
  const epg = useEpg(cred, onSignOut, channels);
  const known = useAccountKnown(cred, onSignOut);
  // The app is covered until the account is known and the channels and the whole guide are in; only at the start (later refreshes are silent).
  // A server that never answers does not keep it covered for good.
  const [loading, setLoading] = useState(true);
  const guideReady = channelsReady && (!channels.length || epg.loaded), loadedAll = guideReady && known;
  // The bar under the logo, as on Android: a step for the channels and one for the guide, then logo by logo.
  const [logos, setLogos] = useState(0);
  const progress = !loading ? 1 : loadedAll ? 0.7 + 0.3 * logos : channelsReady ? 0.4 : 0.1;
  const step = !channelsReady ? 'Loading channels…' : !guideReady ? 'Loading the guide…' : !known ? 'Signing in…' : 'Loading logos…';
  useEffect(() => {
    if (!loadedAll || !loading) return undefined;
    if (epg.saved) { preloadImages(channels.map((c) => c.icon)); setLoading(false); return undefined; }
    let dead = false;
    const done = () => { if (!dead) setLoading(false); };
    const cap = setTimeout(done, 30e3);   // slow logos carry on loading behind the app
    preloadImages(channels.map((c) => c.icon), (p) => { if (!dead) setLogos(p); }).then(done);
    return () => { dead = true; clearTimeout(cap); };
  }, [loadedAll]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(() => setLoading(false), 90e3); return () => clearTimeout(t); }, []);
  // As on Android: loaded, the spinner fades out, then the app fades in.
  const [opening, setOpening] = useState('loading');   // 'loading' | 'leaving' | 'open'
  useEffect(() => {
    if (loading) return undefined;
    setOpening('leaving');
    const fade = setTimeout(() => setOpening('open'), 300);
    return () => clearTimeout(fade);
  }, [loading]);
  const { favs, toggle: toggleFavourite } = useFavourites(cred.u);
  const recents = useRecents(cred.u);
  const dint = useDeinterlace();
  const filter = useChannelFilter({ channels, favs, progsFor: epg.progsFor, epgVersion: epg.version, now });

  // where we are, and the recordings (those running take streams from Multiview)
  const [section, setSection] = useState('home');
  const [watching, setWatching] = useState(false);
  const recs = useRecordings(cred, !watching && section === 'recs');
  const recordingNow = recs.list?.filter((r) => r.status === 'recording').length || 0;
  const disk = storageState(recs.storage);

  // what is playing, and Multiview
  const view = useViewing({ cred, channels, recents, filter, recording: recs.taken });
  const mvFs = useRef(null);   // Multiview's fullscreen, for its button in the top bar
  const { mv, playing } = view;
  // Multiview's screens (the empty slot included) and, for Grid, how many across: the watch page sizes the grid from them
  // (columns / rows, --mvgw) so every row fits the screen height (Watch.css).
  const mvN = mv.tiles.length + (mv.tiles.length < mv.max ? 1 : 0), mvCols = mvN <= 1 ? 1 : mvN <= 4 ? 2 : 3;

  // The player page always opens at the top (the page scroll is shared, so it kept where the last page was scrolled).
  const scrollRef = useRef(null);
  useEffect(() => { if (watching && scrollRef.current) scrollRef.current.scrollTop = 0; }, [watching]);
  const [searchQ, setSearchQ] = useState('');
  const active = !!playing || mv.on;
  useEffect(() => { if (!active) setWatching(false); }, [active]);
  const goSection = useCallback((id) => { setSection(id); setWatching(false); }, []);

  // dialogs, toast, keyboard
  const [progInfo, setProgInfo] = useState(null);   // { channel, prog, canReplay }: the programme whose details are open
  const [help, setHelp] = useState(false);
  const [news, setNews] = useState(() => newsToShow(fresh));   // What's new: once after an update, and from Settings
  const clash = useRecordingConflict(cred, recs);
  const [recAsk, setRecAsk] = useState(null);   // a recording waiting for the viewer to confirm stopping or cancelling it
  const { message, kind: toastKind, n: toastN, say, dismiss } = useToast();
  useEffect(() => {
    syncProfile(cred);
    const back = () => { if (!document.hidden) resyncProfile(cred); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [cred.u]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Every favourite star (guide, player, keyboard) confirms what it did.
  const toggleFav = useCallback((id) => {
    const name = channels.find((c) => c.id === id)?.name;
    notify((favs.has(id) ? 'Removed from favourites' : 'Added to favourites') + (name ? ': ' + name : ''));
    toggleFavourite(id);
  }, [channels, favs, toggleFavourite]);
  useEffect(() => {   // the connection dropped or came back
    const off = () => notifyError('You’re offline', 10000);
    const on = () => notify('Back online');
    addEventListener('offline', off); addEventListener('online', on);
    return () => { removeEventListener('offline', off); removeEventListener('online', on); };
  }, []);

  // Picking a channel anywhere plays it and opens the watch view.
  const watch = useCallback(async (c, replay) => { if (!(await view.check(c))) return; view.pickNow(c, replay); setWatching(true); }, [view.pickNow, view.check]);   // eslint-disable-line react-hooks/exhaustive-deps
  const openInfo = useCallback((channel, prog, canReplay) => setProgInfo({ channel, prog, canReplay }), []);
  useRemoteNav({ watching, section, back: () => setWatching(false), home: () => goSection('home') });
  useShortcuts({ player: playerRef, guide: guideRef, channels, visible: filter.visible, sel: view.sel, favs, help, setHelp, pick: watch, toggleFav,
    backToLive: view.backToLive, say, openSearch: () => goSection('search') });

  const signOut = () => { cache.clear(); epg.clear(); onSignOut(); };

  const progs = playing ? epg.progsFor(playing.id) : [];
  const aboutAt = view.replay ? view.replay.s : now;   // replay: the programme being replayed; live: what's on now
  const aboutProg = progs.find((p) => p.s <= aboutAt && aboutAt < p.e);
  // Remember the programme being watched (live or replay) for Home's Continue watching card.
  useEffect(() => {
    if (playing && aboutProg) recents.setLast({ id: playing.id, s: aboutProg.s, e: aboutProg.e, title: aboutProg.title || '' });
  }, [playing?.id, aboutProg?.s]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Is this programme the one on screen (or on one of Multiview's)? Its details then offer no Watch.
  const onScreen = (ch, p) => {
    const live = p.s <= now && now < p.e;
    if (mv.on) return live && mv.tiles.includes(ch.id);
    if (playing?.id !== ch.id) return false;
    const r = view.replay;
    return r ? (r.s >= p.s && r.s < p.e) || (!!r.rewound && live) : live;
  };
  // A programme's recording and what its details can do about it (null: this viewer can't record).
  const recFor = (channel, prog) => (!recs.canManage ? null : {
    rec: recs.forProg(channel.id, prog),
    onRecord: (from) => { recs.record(channel, prog, from); setProgInfo(null); },
    onSeries: () => { recs.series(channel, prog); setProgInfo(null); },
    onCancel: () => { setRecAsk(recs.forProg(channel.id, prog)); setProgInfo(null); },
  });
  const mode = !active ? 'off' : watching ? 'full' : 'mini';
  const dock = useMiniDock(mode === 'mini');
  const theme = useTheme();
  const common = { channels, byId: view.byId, progsFor: epg.progsFor, favs, now, playingId: playing?.id, onPick: watch, onInfo: openInfo };

  let page = null;
  if (!watching) {
    if (section === 'home') page = <Home {...common} cred={cred} recentIds={recents.ids} lastWatched={recents.last} watchCounts={recents.counts} favCats={recents.favCats} onSection={goSection} />;
    else if (section === 'guide') page = <GuidePage guideRef={guideRef} filter={filter} groups={groups} total={channels.length} selId={view.playing?.id || ''} epg={epg} favs={favs} onToggleFav={toggleFav} onPick={watch} onInfo={openInfo} now={now} error={error} />;
    else if (section === 'explore') page = <Explore {...common} groups={groups} favCats={recents.favCats} onFavCats={recents.setFavCats} />;
    else if (section === 'recs' && recs.enabled) page = <RecordingsPage recs={recs} cred={cred} byId={view.byId} now={now} onPick={watch} />;
    else if (section === 'search') page = <SearchPage {...common} onToggleFav={toggleFav} user={cred.u} q={searchQ} setQ={setSearchQ} />;
    else if (section === 'account' && config.source !== 'm3u') page = <AccountPage cred={cred} recordingNow={recordingNow} taken={recs.taken} onSignOut={signOut} />;
    else if (section === 'settings' || section === 'account') page = <SettingsPage cred={cred} onSignOut={signOut} theme={theme} onClearRecents={recents.clear} channels={channels} progsFor={epg.progsFor} favCats={recents.favCats} onFavCats={recents.setFavCats} fetched={epg.fetched} onRefresh={() => Promise.all([refreshChannels(), epg.refresh()]).then(([, updated]) => updated)} onKeys={() => setHelp('keys')} onAbout={() => setHelp('about')} onNews={() => setNews(true)} />;
  }
  // Mini player: in Multiview it shows only the lead tile (pip: the big one, else the one heard; Watch.css); its title is that tile's channel, with the other
  // channels still streaming under it (+ News 24, Sport One). X stops everything.
  const miniCh = mv.on ? view.byId.get(mv.tiles[mv.lead]) || playing : playing;
  // the mini bar: the other Multiview channels still streaming ("+ News 24, Sport One"); none: the programme on now
  const miniOthers = mv.on ? mv.tiles.filter((id, i) => i !== mv.lead).map((id) => view.byId.get(id)?.name).filter(Boolean).join(', ') : '';
  const stopAll = () => { if (mv.on) mv.toggle(); view.stop(); };
  // While watching, the channel is named in the player itself.
  const title = watching ? (mv.on ? 'Multiview' : 'Watching') : PAGES.find((s) => s.id === section)?.name;

  return (
    <div className={'app' + (mode === 'mini' ? ' has-mini' : '') + (opening === 'open' ? '' : ' is-opening')}>
      {opening !== 'open' && <div className={'app__loading' + (opening === 'leaving' ? ' is-leaving' : '')}><Spinner size={56} />
        <div className="app__progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><div style={{ transform: `scaleX(${progress})` }} /></div>
        <LoadingText text={step} />
      </div>}
      <NavRail section={section} onSection={goSection} shown={{ recordings: recs.enabled }}
        live={{ recs: recordingNow ? { text: 'Recording now' } : disk.full ? { text: 'Recordings storage is full' } : disk.nearlyFull ? { text: 'Recordings storage is nearly full', warn: true } : null }} user={cred.u} />
      <div className="app__body">
        <Topbar title={title} onBack={watching ? () => setWatching(false) : undefined}
          onClose={watching ? () => { if (mv.on) mv.toggle(); view.stop(); setWatching(false); } : undefined}
          multiview={watching && mv.available ? { on: mv.on, toggle: mv.toggle, layout: mv.layout, max: mv.limit, setLayout: mv.setLayout, fullscreen: () => mvFs.current?.() } : null}
          onAccount={() => goSection('account')} onSettings={() => goSection('settings')} />
        <main ref={scrollRef} className={'app__scroll' + (!watching && section === 'guide' ? ' is-fixed' : '') + (!watching && section === 'home' ? ' is-home' : '')}>
          {page && <div className="page" key={section}>{page}</div>}
          <div className={`watch is-${mode}${mv.on ? ` is-multi mv-${mv.layout}` : ''}`}
            style={mv.on ? { ...dock.style, '--mvn': mvN, '--mvgw': mvCols / Math.ceil(mvN / mvCols) } : dock.style}>
            <div className="watch__main">
              <div className="watch__stage">
                {mode === 'mini' && (
                  <div className="mini__bar" onPointerDown={dock.onDragStart}>
                    <span className="mini__resize" onPointerDown={dock.onResizeStart} title="Drag to resize" aria-hidden="true" />
                    <span className="mini__name" role="button" tabIndex={0} title="Open the player" onClick={() => { if (!dock.dragged()) setWatching(true); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setWatching(true); } }}><b>{miniCh?.name || ''}</b><span>{miniOthers ? '+ ' + miniOthers : onNow(progs, now)?.title || ''}</span></span>
                    <Button variant="icon" onClick={stopAll} aria-label="Stop" title={mv.on ? 'Stop every stream' : 'Stop'} icon={<Close size={18} />} />
                  </div>
                )}
                <MultiView on={mv.on} tiles={mv.tiles} keys={mv.keys} solo={mv.solo} audio={mv.audio} max={mv.max} byId={view.byId} layout={mv.layout} fsRef={mvFs}
                  player={{ mini: mode === 'mini', cred, now, dint, vdeint: dint.vdeint || dint.deint, progsFor: epg.progsFor, favs, onToggleFav: toggleFav }}
                  onAudio={mv.setAudio} onPromote={mv.promote} onRemove={mv.remove}
                  first={(
                    <Player mini={mode === 'mini'} onMini={mode === 'full' ? () => setWatching(false) : null} ref={playerRef} deint={dint.deint} vdeint={dint.vdeint} dint={dint} forceMuted={mv.on && mv.audio !== 0}
                      onPrev={mv.on ? undefined : () => view.zap(-1)} onNext={mv.on ? undefined : () => view.zap(1)}
                      channel={playing} replay={view.replay} cred={cred} onBackToLive={view.backToLive} onSeek={view.seekTo}
                      progs={progs} now={now} isFav={!!playing && favs.has(playing.id)} onToggleFav={() => playing && toggleFav(playing.id)} />
                  )} />
              </div>
              {mode === 'full' && !mv.on && (
                <div className="watch__info">
                  <About channel={playing} prog={aboutProg} now={now} replay={!!view.replay} past={!!view.replay && !view.replay.rewound} rec={playing && aboutProg ? recFor(playing, aboutProg) : null} />
                  <UpNext channel={playing} progs={progs} now={now} onInfo={openInfo} />
                </div>
              )}
            </div>
            {mode === 'full' && <ChannelPanel channels={channels} groups={groups} byId={view.byId} favs={favs} recentIds={recents.ids} playingId={playing?.id} inGrid={mv.on ? mv.tiles : null} progsFor={epg.progsFor} now={now} onPick={view.pick} />}
          </div>
        </main>
      </div>
      {mv.pending && view.byId.get(mv.pending) && (
        <MultiviewPick channel={view.byId.get(mv.pending)} tiles={mv.tiles} byId={view.byId} layout={mv.layout} progsFor={epg.progsFor} now={now} onPlace={mv.place} onClose={mv.cancelPick} />
      )}
      {help && <ShortcutsModal part={help === 'about' ? 'about' : 'keys'} onClose={() => setHelp(false)} />}
      {progInfo && <ProgrammeModal channel={progInfo.channel} prog={progInfo.prog} canReplay={progInfo.canReplay} now={now}
        watching={onScreen(progInfo.channel, progInfo.prog)} onLive={mv.on ? mv.tiles.includes(progInfo.channel.id) : playing?.id === progInfo.channel.id && !view.replay}
        rec={recFor(progInfo.channel, progInfo.prog)}
        onWatch={(replay) => { const { channel } = progInfo; setProgInfo(null); watch(channel, replay || null); }}
        onClose={() => setProgInfo(null)} />}
      {clash.conflict && <ConflictDialog conflict={clash.conflict} onRetry={clash.retry} onCancel={clash.cancel} onIgnore={clash.ignore}
        onStopWatching={active ? () => { stopAll(); setWatching(false); clash.afterStopping(); } : null} />}
      {recAsk && <RecordingConfirm r={recAsk} kind={recAsk.status === 'recording' ? 'stop' : 'cancel'} channel={view.byId.get(recAsk.channelId)} now={now}
        onConfirm={() => { (recAsk.status === 'recording' ? recs.stop : recs.remove)(recAsk); setRecAsk(null); }} onClose={() => setRecAsk(null)} />}
      {fresh && opening === 'open' && <PasswordWarning cred={cred} />}
      {news && opening === 'open' && <WhatsNew onClose={() => { newsSeen(); setNews(false); }} />}
      <PinDialog />
      <Toast key={toastN} message={message} kind={toastKind} onDismiss={dismiss} />
    </div>
  );
}
