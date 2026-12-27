import { useCallback, useEffect, useState } from 'react';
import { apiSession, SESSION_EVENT } from '../lib/dispatcharr/apiSession.js';
import { config } from '../lib/config.js';
import { userLS } from '../lib/storage.js';
import { deleteRecording, recordingOverview, scheduleRecording, recordSeries, removeSeries, stopRecording } from '../lib/recordings.js';
import { errorText } from '../lib/errorText.js';
import { notify, notifyError } from '../lib/notify.js';

// Dispatcharr's recordings, as this viewer's Dispatcharr user allows (dvr 'view' or 'manage'; RECORDINGS on in .env):
// the list and the actions (manage only). `forProg` finds the recording of one programme, for the
// Record button in its details.
// The list is read every 30 s while the Recordings page is open (`viewing`) or something is recording, else every 5
// minutes, or as soon as the next scheduled one starts.
const BUSY = 30e3, IDLE = 5 * 60e3;
const nextRead = (list, viewing) => {
  if (viewing || list?.some((r) => r.status === 'recording')) return BUSY;
  const starts = (list || []).filter((r) => r.status === 'scheduled').map((r) => r.start - Date.now() + 5e3);
  return Math.max(BUSY, Math.min(IDLE, ...starts));
};

// What a refusal means for recordings; the rest as anywhere (lib/errorText.js).
const REFUSED = { 507: 'Recordings storage is full', 409: 'Too many recordings at once', 401: 'No permission to record', 403: 'No permission to record' };

export function useRecordings(cred, viewing = false) {
  // Start from the last known answer (kept per user), so Recordings is in the menu at once on a reload; the server's
  // answer then confirms or corrects it.
  const [dvr, setDvr] = useState(() => (config.recordings ? userLS(cred.u).get('dvr', 'none') : 'none'));
  useEffect(() => {
    if (!config.recordings) return undefined;
    let live = true, timer = null;
    const ask = () => apiSession(cred).then((s) => {
      if (!live) return;
      if (s.uncertain) timer = setTimeout(ask, 15e3);   // no answer yet: keep asking
      else { setStreamLimit(s.account?.streamLimit || 0); setDvr(s.dvr); userLS(cred.u).set('dvr', s.dvr); }
    });
    ask();
    window.addEventListener(SESSION_EVENT, ask);
    return () => { live = false; clearTimeout(timer); window.removeEventListener(SESSION_EVENT, ask); };
  }, [cred]);
  const [streamLimit, setStreamLimit] = useState(0);   // set in Dispatcharr for this account; 0 = none
  const enabled = dvr !== 'none', canManage = dvr === 'manage';
  const [list, setList] = useState(null);   // null = not loaded yet
  const [error, setError] = useState('');
  const [seriesList, setSeriesList] = useState([]);
  const [storage, setStorage] = useState(null);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const all = await recordingOverview(cred);
      setList(all.list); setStorage(all.storage); setSeriesList(all.series); setError('');
      return all.list;
    } catch (e) { console.warn('recordings', e); setError(errorText(e)); return null; }
  }, [cred, enabled]);
  const recording = !!list?.some((r) => r.status === 'recording');
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true, timer = null, retry = 5e3;
    const read = async () => {
      const got = await refresh();
      if (!live) return;
      // A list that did not arrive is asked for again soon, not at the next idle read.
      timer = setTimeout(read, got ? nextRead(got, viewing) : retry);
      retry = got ? 5e3 : Math.min(retry * 2, 30e3);
    };
    read();
    return () => { live = false; clearTimeout(timer); };
  }, [enabled, refresh, viewing, recording]);   // eslint-disable-line react-hooks/exhaustive-deps -- recording: restarts the wait

  const act = useCallback(async (fn, done) => {
    try { await fn(); notify(done); } catch (e) { console.warn('recording', e); notifyError(errorText(e, REFUSED)); }
    refresh();
  }, [refresh]);
  const record = useCallback((channel, prog, from) => act(() => scheduleRecording(cred, channel, prog, from), 'Recording scheduled: ' + (prog.title || channel.name)), [act, cred]);
  const series = useCallback((channel, prog) => act(() => recordSeries(cred, channel, prog), 'Series scheduled: ' + prog.title), [act, cred]);
  const stopSeries = useCallback((r) => act(() => removeSeries(cred, r), 'Series cancelled: ' + r.title), [act, cred]);
  const stop = useCallback((r) => act(() => stopRecording(cred, r.id), 'Recording stopped: ' + r.title), [act, cred]);
  const remove = useCallback((r) => act(() => deleteRecording(cred, r.id), (r.status === 'scheduled' ? 'Recording cancelled: ' : 'Recording deleted: ') + r.title), [act, cred]);
  const forProg = useCallback((channelId, prog) => list?.find((r) => r.channelId === channelId && r.status !== 'stopped'
    // the whole programme, or only part of it (recorded from a chosen time): starts inside it, ends with it
    && r.start > prog.s - 5 * 60e3 && r.start < prog.e && Math.abs(r.end - prog.e) < 5 * 60e3) || null, [list]);

  // The streams this viewer's own recordings hold and Dispatcharr's count leaves out, as on Android: only with a stream limit
  // of their own do they come off it.
  const taken = streamLimit > 0 ? list?.filter((r) => r.mine && r.status === 'recording').length || 0 : 0;

  return { enabled, canManage, taken, list, storage, error, refresh, record, series, seriesList, stopSeries, stop, remove, forProg };
}
