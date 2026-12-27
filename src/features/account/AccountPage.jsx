import { useEffect, useState } from 'react';
import Button, { CancelButton } from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { LogOut, RefreshIcon } from '../../components/ui/Icons.jsx';
import { Skeleton } from '../../components/ui/Loading.jsx';
import { xc } from '../../lib/dispatcharr/session.js';
import { apiSession, SESSION_EVENT } from '../../lib/dispatcharr/apiSession.js';
import { config } from '../../lib/config.js';
import { usePublicIp } from '../../hooks/usePublicIp.js';
import { notify, notifyWarn } from '../../lib/notify.js';
import './AccountModal.css';
import '../settings/Pages.css';
import { PasswordNote } from './PasswordNotice.jsx';
import { day, left } from '../../lib/expiry.js';
import { copyText } from '../../lib/clipboard.js';
import { flag } from '../../lib/format.js';

const LEVELS = { 0: 'Streamer', 1: 'Standard', 10: 'Admin' };
const DVR = { none: 'No access', view: 'View only', manage: 'Record and manage' };
const Row = ({ k, children }) => <div className="srow"><span className="srow__name">{k}</span><span className="srow__value">{children}</span></div>;
const Stat = ({ label, kind, children, note }) => (
  <div className="stat"><span className="stat__label">{label}</span><span className={'stat__value' + (kind ? ' is-' + kind : '')}>{children}</span>{note && <span className="stat__note">{note}</span>}</div>
);

// The account, as on the TV and phone: who is signed in, the subscription, streams and public IP at a glance, then the
// details a tab at a time. Read when the page opens and again on Refresh; never polled.
// recordingNow: recordings running at this moment; taken: the streams this viewer's own ones hold.
const NO_ANSWER = 'No answer, try in a minute';   // down, or it has had its 3 logins this minute

export default function AccountPage({ cred, recordingNow = 0, taken = 0, onSignOut }) {
  const [xi, setXi] = useState(null);
  const [ses, setSes] = useState(null);
  const [asked, setAsked] = useState(0), [refreshing, setRefreshing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [trying, setTrying] = useState(false), [tried, setTried] = useState(0);
  const ip = usePublicIp(cred, asked + tried);
  // The passwords may be the same by now: what was off comes on without signing in again.
  const retry = async () => {
    setTrying(true);
    const r = await apiSession(cred, true, false);
    setTrying(false);
    if (r.uncertain) return notifyWarn(NO_ANSWER);
    if (!r.token) return notifyWarn('The passwords don’t match');
    setSes(r); setTried((n) => n + 1);
    window.dispatchEvent(new Event(SESSION_EVENT));
    notify('Connection established');
  };
  useEffect(() => {
    let live = true;
    const streams = xc(cred, '').then((r) => live && setXi(r)).catch(() => live && setXi({}));
    const session = apiSession(cred, asked > 0, !asked).then((r) => { if (!live) return; if (asked && r.uncertain) return notifyWarn(NO_ANSWER); setSes(r); if (asked) window.dispatchEvent(new Event(SESSION_EVENT)); });
    Promise.all([streams, session]).then(() => live && setRefreshing(false));
    return () => { live = false; };
  }, [cred, asked]);

  const u = xi?.user_info || {};
  const a = ses?.account;
  const providers = a?.providers || [];
  const first = providers.reduce((a, b) => (!a || Date.parse(b.expires) < Date.parse(a.expires) ? b : a), null);   // the one that ends first
  const soonest = first && left(first.expires);
  const streams = a?.streamLimit || +u.max_connections || null;
  const recLimit = config.maxRecordings === 'account' ? a?.streamLimit : config.maxRecordings;
  const copyIp = async () => ((await copyText(ip.ip)) ? notify('IP copied') : notifyWarn('That didn’t work'));

  return (
    <div className="spage">
      <div className="who">
        <span className="who__avatar">{cred.u.slice(0, 1).toUpperCase()}</span>
        <div className="who__text">
          <div className="who__name" translate="no">{cred.u}</div>
          <div className="who__sub">{[a?.name !== cred.u && a?.name, a?.email].filter(Boolean).join(' · ')}</div>
          {ses && !ses.mismatch && <span className="who__role">{LEVELS[a?.level ?? (ses.token ? ses.level : 0)] || 'Viewer'}</span>}
        </div>
        <div className="who__actions">
          <Button variant="action" onClick={() => { setRefreshing(true); setAsked((n) => n + 1); }} loading={refreshing} icon={<RefreshIcon size={18} />}>Refresh</Button>
          <Button variant="danger" onClick={() => setLeaving(true)} icon={<LogOut size={18} />}>Sign out</Button>
        </div>
      </div>

      {ses?.mismatch && <PasswordNote onRetry={retry} trying={trying} />}

      <div className="stats">
        <Stat label="Subscription" kind={soonest?.kind} note={first && <><span>{first.name}</span> · <span>{day(first.expires)}</span></>}>{soonest ? soonest.text : '—'}</Stat>
        <Stat label="Streams in use">{xi ? `${(+u.active_cons || 0) + taken} / ${streams ?? '—'}` : <Skeleton />}</Stat>
        <Stat label="Dispatcharr’s IP" note={ip?.city}>
          {ip ? <button type="button" className="stat__ip" onClick={copyIp} title="Copy Dispatcharr’s IP">{flag(ip.country)}{'  '}{ip.ip}</button> : '—'}
        </Stat>
      </div>

      {providers.length > 0 && (
        <section className="ssec"><h2 className="label">Subscription</h2><div className="scard">
          {providers.map((p) => { const l = left(p.expires); return <Row key={p.name} k={p.name}>{day(p.expires)} <span className={'acct__left is-' + l.kind}>{l.text}</span></Row>; })}
        </div></section>
      )}
      {(a || ses?.token) && (
        <section className="ssec"><h2 className="label">Access</h2><div className="scard">
          {a && <Row k="Catch-up">{a.catchup ? 'Yes' : 'No'}</Row>}
          {a && <Row k="VOD (movies and series)">{a.movies && a.series ? 'Movies, Series' : a.movies ? 'Movies' : a.series ? 'Series' : 'No'}</Row>}
          {ses?.token && <Row k="Recordings">{DVR[ses.dvr]}</Row>}
          {ses?.token && ses.dvr !== 'none' && (
            <Row k="Recording at once">
              {recordingNow > 0 && <i className="acct__rec" aria-hidden="true" />}
              {recLimit ? `${recordingNow} / ${recLimit}` : recordingNow ? `${recordingNow} now (no limit)` : 'No limit'}
            </Row>
          )}
          {a?.hideAdult && <Row k="Adult content">Hidden</Row>}
        </div></section>
      )}

      {leaving && (
        <Modal title="Sign out?" onClose={() => setLeaving(false)}>
          <p>You will need your username and password to sign in again.</p>
          <div className="sactions"><CancelButton onClick={() => setLeaving(false)} /><Button variant="danger" onClick={onSignOut} icon={<LogOut size={16} />}>Sign out</Button></div>
        </Modal>
      )}
    </div>
  );
}
