// The XC password lets a viewer in; Dispatcharr's own login, which recordings, account details and the public IP need, only
// takes it when both passwords are the same. When they differ: a pop-up on signing in, and a note that stays on the account page.
import { useEffect, useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { Check, InfoIcon, RefreshIcon } from '../../components/ui/Icons.jsx';
import { apiSession } from '../../lib/dispatcharr/apiSession.js';

const TITLE = 'Some features are off';
const TEXT = 'Your Dispatcharr password is different from your XC password, so recordings, account details and Dispatcharr’s IP aren’t available. Ask your admin to make them the same.';

/** onRetry: asks Dispatcharr once more with the password the viewer signed in with; nothing asks by itself. */
export const PasswordNote = ({ onRetry, trying }) => (
  <div className="acct__warn" role="note">
    <InfoIcon size={20} />
    <div><b>{TITLE}</b><p>{TEXT}</p></div>
    <Button variant="warning" icon={<RefreshIcon size={18} />} onClick={onRetry} loading={trying}>Try again</Button>
  </div>
);

export function PasswordWarning({ cred }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    apiSession(cred).then((s) => live && s.mismatch && setOpen(true));
    return () => { live = false; };
  }, [cred]);
  return open && (
    <Modal title={TITLE} onClose={() => setOpen(false)}>
      <p>{TEXT}</p>
      <div className="sactions"><Button variant="action" onClick={() => setOpen(false)} icon={<Check size={16} />}>OK</Button></div>
    </Modal>
  );
}
