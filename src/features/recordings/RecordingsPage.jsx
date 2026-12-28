import { useEffect, useRef, useState } from 'react';
import ChannelLogo from '../../components/ChannelLogo.jsx';
import Button from '../../components/ui/Button.jsx';
import { Close, DownloadIcon, Play, RecordIcon, SkipPrev, StopIcon, Trash } from '../../components/ui/Icons.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { fmt } from '../../lib/format.js';
import Spinner from '../../components/ui/Spinner.jsx';
import { prepareRecording, recordingMp4Url, recordingUrl, releaseRecording, storageState } from '../../lib/recordings.js';
import { lang } from '../../lib/i18n.js';
import RecordingConfirm from './RecordingConfirm.jsx';
import Loading from '../../components/ui/Loading.jsx';
import './Recordings.css';

const day = (t) => new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
const mins = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`; };
const STATUS = { recording: 'Recording', scheduled: 'Scheduled', completed: 'Recorded', stopped: 'Stopped', interrupted: 'Interrupted', failed: 'Failed', unknown: 'Unknown' };
const STATUS_PT = { recording: 'A gravar', scheduled: 'Agendada', completed: 'Gravada', stopped: 'Parada', interrupted: 'Interrompida', failed: 'Falhou', unknown: 'Desconhecida' };   // here, not in i18n.pt.js: one recording, where the section titles are plural

// Dispatcharr's recordings: recording now, scheduled, and finished ones (play in the page or download).
// New recordings are made from a programme's details in the guide, search or Home (the Record button).
export default function RecordingsPage({ recs, cred, byId, now, onPick }) {
  const [playing, setPlaying] = useState(null);   // { rec, url?, failed? }: url empty while the server converts it
  const [confirm, setConfirm] = useState(null);
  // The server's browser copy lives only while the player is open: closing it (or leaving the page) releases it.
  const held = useRef(null);
  const release = () => { if (held.current != null) { releaseRecording(cred, held.current); held.current = null; } };
  useEffect(() => {
    const away = () => { if (held.current != null) releaseRecording(cred, held.current); held.current = null; };
    window.addEventListener('pagehide', away);
    return () => { window.removeEventListener('pagehide', away); away(); };
  }, [cred]);
  const [firstPlay, setFirstPlay] = useState(null);   // Play warns first: the server converts it each time
  const [stopping, setStopping] = useState(null);   // { r, series }: the Stop button asks first
  if (recs.list === null) return recs.error ? <p className="empty">{recs.error}</p> : <Loading />;
  // The viewer's own by state; everyone else's (and those made in Dispatcharr itself) in a section of their own at the end.
  const own = recs.list.filter((r) => r.mine);
  const live = own.filter((r) => r.status === 'recording');
  const later = own.filter((r) => r.status === 'scheduled').sort((a, b) => a.start - b.start);
  const done = own.filter((r) => r.status !== 'recording' && r.status !== 'scheduled');
  const rank = (r) => (r.status === 'recording' ? 0 : r.status === 'scheduled' ? 1 : 2);
  const others = recs.list.filter((r) => !r.mine).sort((a, b) => rank(a) - rank(b) || b.start - a.start);
  const play = async (r) => {
    release();
    held.current = r.id;
    setPlaying({ rec: r, url: '' });
    try { await prepareRecording(cred, r.id); const url = await recordingMp4Url(cred, r.id); setPlaying((p) => (p?.rec.id === r.id ? { rec: r, url } : p)); }
    catch { setPlaying((p) => (p?.rec.id === r.id ? { rec: r, url: '', failed: true } : p)); }
  };
  const download = async (r) => { location.href = await recordingUrl(cred, r.id, true); };

  const row = (r) => {
    const c = byId.get(r.channelId);
    const pct = r.status === 'recording' ? Math.min(100, Math.max(0, (now - r.start) / (r.end - r.start) * 100)) : 0;
    return (
      <li key={r.id} className={'rec rec--' + r.status}>
        <span className="rec__logo">{c ? <ChannelLogo channel={c} /> : <RecordIcon size={20} />}</span>
        <span className="rec__text">
          <span className={'rec__pill is-' + r.status} translate="no">{r.status === 'recording' && <span className="rec__dot" aria-hidden="true" />}{(lang === 'pt' ? STATUS_PT : STATUS)[r.status] || r.status}</span>
          <span className="rec__title">{r.title}</span>
          <span className="rec__meta">
            {!r.mine && <>{r.startedBy ? `Started by ${r.startedBy}` : 'Started outside the app'} · </>}{c?.name || 'Channel ' + r.channelId} · {r.actual && r.status !== 'recording' ? <>{day(r.actual.from)} {fmt(r.actual.from)} – {fmt(r.actual.to)} · {mins(r.actual.to - r.actual.from)}</> : <>{day(r.start)} {fmt(r.start)} – {fmt(r.end)}</>}
          </span>
          {r.status === 'recording' && <span className="rec__bar"><i style={{ width: pct + '%' }} /></span>}
        </span>
        <span className="rec__actions">
          {r.status === 'recording' && c && <Button variant="action" onClick={() => onPick(c)} icon={<Play size={14} />}>Watch live</Button>}
          {r.status === 'recording' && recs.canManage && <Button variant="danger" onClick={() => setStopping({ r, series: false })} icon={<StopIcon size={14} />}>Stop recording</Button>}
          {r.file && <Button variant="action" onClick={() => setFirstPlay(r)} icon={<Play size={14} />}>Play</Button>}
          {r.file && <Button variant="icon" onClick={() => download(r)} aria-label={'Download ' + r.title} title="Download" icon={<DownloadIcon size={18} />} />}
          {r.status !== 'recording' && recs.canManage && <Button variant="danger" onClick={() => setConfirm(r)} icon={r.status === 'scheduled' ? <Close size={16} /> : <Trash size={16} />} aria-label={(r.status === 'scheduled' ? 'Cancel ' : 'Delete ') + r.title}>{r.status === 'scheduled' ? 'Cancel' : 'Delete'}</Button>}
        </span>
      </li>
    );
  };

  return (
    <div className="recs">
      <StorageMeter st={recs.storage} />
      {!recs.list.length && !recs.seriesList?.length && (
        <div className="empty">
          <RecordIcon size={32} />
          <b>No recordings yet</b>
          <span>{recs.canManage ? 'Open a programme on now or coming up and press Record.' : 'Recordings on channels you can watch show up here.'}</span>
        </div>
      )}
      {live.length > 0 && <section><h2 className="recs__h">Recording now</h2><ul className="recs__list">{live.map(row)}</ul></section>}
      {later.length > 0 && <section><h2 className="recs__h">Scheduled <span className="muted">· {later.length}</span></h2><ul className="recs__list">{later.map(row)}</ul></section>}
      {recs.seriesList?.length > 0 && (
        <section>
          <h2 className="recs__h">Every episode <span className="muted">· {recs.seriesList.length}</span></h2>
          <ul className="recs__list">
            {recs.seriesList.map((r) => {
              const c = byId.get(r.channelId);
              return (
                <li key={r.tvgId + '|' + r.title} className="rec">
                  <span className="rec__logo">{c ? <ChannelLogo channel={c} /> : <RecordIcon size={20} />}</span>
                  <span className="rec__text">
                    <span className="rec__title">{r.title}</span>
                    <span className="rec__meta"><b>Every episode</b> · {c?.name || 'Any channel'} · its upcoming airings show under Scheduled</span>
                  </span>
                  <span className="rec__actions">
                    {recs.canManage && <Button variant="danger" onClick={() => setStopping({ r, series: true })} icon={<StopIcon size={14} />}>Stop recording</Button>}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {done.length > 0 && <section><h2 className="recs__h">Recorded <span className="muted">· {done.length}</span></h2><ul className="recs__list">{done.map(row)}</ul></section>}
      {others.length > 0 && <section><h2 className="recs__h">Other recordings <span className="muted">· {others.length}</span></h2><ul className="recs__list">{others.map(row)}</ul></section>}

      {playing && (
        <Modal wide title={playing.rec.title} onClose={() => { release(); setPlaying(null); }}>
          {playing.url && !playing.failed && <video className="recs__video" src={playing.url} controls autoPlay playsInline onPlay={() => playing.ended && setPlaying({ ...playing, ended: false })} onEnded={() => setPlaying({ ...playing, ended: true })} onError={() => setPlaying({ ...playing, failed: true })} />}
          {playing.ended && (
            <div className="recs__ended">
              <span>The end.</span>
              <Button variant="action" onClick={(e) => { const v = e.currentTarget.closest('.modal__body').querySelector('video'); v.currentTime = 0; v.play(); }} icon={<SkipPrev size={16} />}>From the start</Button>
            </div>
          )}
          {!playing.url && !playing.failed && <div className="recs__prep"><Spinner size={56} /></div>}
          {playing.failed && <p className="muted">This recording won’t play here: the file may be missing or damaged. Try Download and open it in a player such as VLC.</p>}
        </Modal>
      )}
      {firstPlay && (
        <RecordingConfirm r={firstPlay} kind="play" channel={byId.get(firstPlay.channelId)} now={now}
          onConfirm={() => { const r = firstPlay; setFirstPlay(null); play(r); }} onClose={() => setFirstPlay(null)} />
      )}
      {stopping && (
        <RecordingConfirm r={stopping.r} kind={stopping.series ? 'series' : 'stop'} channel={byId.get(stopping.r.channelId)} now={now}
          onConfirm={() => { (stopping.series ? recs.stopSeries : recs.stop)(stopping.r); setStopping(null); }} onClose={() => setStopping(null)} />
      )}
      {confirm && (
        <RecordingConfirm r={confirm} kind={confirm.status === 'scheduled' ? 'cancel' : 'delete'} channel={byId.get(confirm.channelId)} now={now}
          onConfirm={() => { recs.remove(confirm); setConfirm(null); }} onClose={() => setConfirm(null)} />
      )}
    </div>
  );
}

// The shared recordings storage (every viewer together): used of the limit with a bar, yellow when nearly full and red when full.
function StorageMeter({ st }) {
  if (!st || st.used == null) return null;
  const gb = (b) => { const g = b / 1024 ** 3; return (g >= 100 ? g.toFixed(0) : g.toFixed(1)) + ' GB'; };
  const frac = st.limit ? Math.min(1, st.used / st.limit) : 0;
  const { full, nearlyFull } = storageState(st);
  return (
    <div className={'recs__storage' + (full ? ' is-full' : nearlyFull ? ' is-nearly' : '')}>
      <span className="recs__storage-label">Storage</span>
      {st.limit > 0 && <span className="recs__storage-bar"><i style={{ width: `${frac * 100}%` }} /></span>}
      <span className="muted">{st.limit > 0 ? `${gb(st.used)} of ${gb(st.limit)}` : `${gb(st.used)} used`}</span>
      {full && <span className="recs__storage-full">Full: delete recordings to record more</span>}
    </div>
  );
}
