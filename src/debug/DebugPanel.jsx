import { copyText } from '../lib/clipboard.js';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { log } from './debugLog.js';
import { buildReport } from './debugReport.js';
import Loading from '../components/ui/Loading.jsx';
import './DebugPanel.css';

// Debug mode only: a bug button in the corner (red count when errors happened) that opens a drawer with the event log,
// the app's state and tools for bug reports. Ctrl+Shift+D opens and closes it.
const KINDS = { all: 'All', error: 'Errors', warn: 'Warnings', net: 'Network', note: 'Notes' };
const match = (f, e) => f === 'all' || (f === 'net' ? e.kind === 'net' || e.kind === 'neterr' : f === 'error' ? e.kind === 'error' || e.kind === 'neterr' : e.kind === f);
const time = (t) => new Date(t).toLocaleTimeString([], { hour12: false }) + '.' + String(t % 1000).padStart(3, '0');

export default function DebugPanel() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('log');
  const [filter, setFilter] = useState('all');
  const [state, setState] = useState(null);
  const [msg, setMsg] = useState('');
  const version = useSyncExternalStore(log.subscribe, () => log.entries().length + ':' + (log.entries().at(-1)?.id || 0));
  const errors = log.errors() + log.entries().filter((e) => e.kind === 'neterr').length;
  void version;

  useEffect(() => {
    const key = (e) => { if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) { e.preventDefault(); setOpen((o) => !o); } };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  useEffect(() => { if (open && tab === 'state') buildReport().then((r) => { delete r.log; setState(r); }); }, [open, tab]);
  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 2500); };

  const copy = async () => { const r = await buildReport(); flash((await copyText(JSON.stringify(r, null, 2))) ? 'Report copied' : 'Copy failed: use Download'); };
  const download = async () => {
    const r = await buildReport();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }));
    a.download = `dispatcharr-web-report-${new Date().toISOString().replace(/[:.]/g, '-')}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const clearGuide = () => { indexedDB.databases?.().then((dbs) => dbs.forEach((d) => d.name && indexedDB.deleteDatabase(d.name))).finally(() => setTimeout(() => location.reload(), 300)); };
  const clearLearning = () => {
    for (const k of Object.keys(localStorage)) if (/:(watchCounts|catCounts)$/.test(k)) localStorage.removeItem(k);
    flash('Watch counts and categories cleared (reload to see)');
  };

  const rows = log.entries().filter((e) => match(filter, e)).slice().reverse();
  return (
    <>
      <button type="button" className={'dbg__fab' + (errors ? ' has-errors' : '')} onClick={() => setOpen((o) => !o)} title="Debug panel (Ctrl+Shift+D)" aria-label="Debug panel">
        🐞{errors > 0 && <b>{errors}</b>}
      </button>
      {open && (
        <aside className="dbg" aria-label="Debug panel">
          <header className="dbg__head">
            <strong>Debug</strong>
            {['log', 'state', 'tools'].map((t) => <button key={t} type="button" className={tab === t ? 'is-on' : ''} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
            <span className="dbg__msg">{msg}</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close">✕</button>
          </header>
          {tab === 'log' && (
            <>
              <div className="dbg__filters">
                {Object.entries(KINDS).map(([k, n]) => <button key={k} type="button" className={filter === k ? 'is-on' : ''} onClick={() => setFilter(k)}>{n}</button>)}
                <span>{rows.length} of {log.entries().length}</span>
              </div>
              <ol className="dbg__log">
                {rows.map((e) => (
                  <li key={e.id} className={'is-' + e.kind}>
                    <time>{time(e.t)}</time><span>{e.text}</span>
                    {e.stack && <details><summary>stack</summary><pre>{e.stack}</pre></details>}
                  </li>
                ))}
                {!rows.length && <li className="is-note"><span>Nothing here yet.</span></li>}
              </ol>
            </>
          )}
          {tab === 'state' && (state ? <pre className="dbg__state">{JSON.stringify(state, null, 2)}</pre> : <Loading />)}
          {tab === 'tools' && (
            <div className="dbg__tools">
              <button type="button" onClick={copy}>Copy bug report</button>
              <button type="button" onClick={download}>Download bug report</button>
              <button type="button" onClick={() => { log.clear(); flash('Log cleared'); }}>Clear the log</button>
              <button type="button" onClick={clearLearning}>Reset watch counts and categories</button>
              <button type="button" onClick={clearGuide}>Clear the cached guide and reload</button>
              <p>The report has the app and server state, this browser, the saved settings and the log; passwords are blanked.</p>
            </div>
          )}
        </aside>
      )}
    </>
  );
}
