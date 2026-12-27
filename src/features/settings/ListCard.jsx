// With a playlist there is no account page: the list in use, and what its provider says about it, sit on top of Settings.
import { useEffect, useState } from 'react';
import Button, { CancelButton } from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { ListIcon, LogOut, RefreshIcon } from '../../components/ui/Icons.jsx';
import { xc } from '../../lib/dispatcharr/session.js';
import { day, left } from '../../lib/expiry.js';

// The host the playlist comes from (never the rest of the address: it holds the password).
function hostOf(cred) {
  try { return new URL(JSON.parse(atob(cred.p.slice(4).replace(/-/g, '+').replace(/_/g, '/'))).m3u).host; } catch { return ''; }
}

export default function ListCard({ cred, onSignOut }) {
  const [info, setInfo] = useState(null);
  const [asked, setAsked] = useState(0);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let live = true;
    xc(cred, '').then((r) => live && setInfo(r.user_info || {})).catch(() => live && setInfo({}));
    return () => { live = false; };
  }, [cred, asked]);

  const max = +info?.max_connections || 0;
  const active = +info?.active_cons || 0;
  const expires = +info?.exp_date ? new Date(+info.exp_date * 1000).toISOString() : '';
  const ends = expires && left(expires);
  return (
    <section className="lcard">
      <div className="lcard__head">
        <span className="lcard__icon"><ListIcon size={26} /></span>
        <div className="lcard__text">
          <div className="lcard__name" translate="no">{cred.u}</div>
          <div className="lcard__host" translate="no">{hostOf(cred)}</div>
        </div>
      </div>
      {(max > 0 || ends) && (
        <div className="lcard__facts">
          {max > 0 && (
            <div className="lcard__fact">
              <span>Streams</span><b>{active} / {max}</b>
              <i className="lcard__bar"><i style={{ width: Math.min(100, (active / max) * 100) + '%' }} /></i>
            </div>
          )}
          {ends && (
            <div className="lcard__fact">
              <span>Subscription</span><b className={'is-' + ends.kind}>{ends.text}</b><small>{day(expires)}</small>
            </div>
          )}
        </div>
      )}
      <div className="lcard__actions">
        <Button variant="action" onClick={() => setAsked((n) => n + 1)} icon={<RefreshIcon size={16} />}>Refresh</Button>
        <Button variant="danger" onClick={() => setLeaving(true)} icon={<LogOut size={18} />}>Remove list</Button>
      </div>
      {leaving && (
        <Modal title="Remove this list?" onClose={() => setLeaving(false)}>
          <p>You will need its link or login to add it again.</p>
          <div className="sactions"><CancelButton onClick={() => setLeaving(false)} /><Button variant="danger" onClick={onSignOut} icon={<LogOut size={16} />}>Remove list</Button></div>
        </Modal>
      )}
    </section>
  );
}
