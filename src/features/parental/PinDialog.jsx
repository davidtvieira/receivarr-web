import { useState } from 'react';
import Modal from '../../components/ui/Modal.jsx';
import { cancelPin, pinWait, setPin, submitPin, useParental } from '../../lib/parental.js';
import { notify } from '../../lib/notify.js';
import './Parental.css';

function PinInput({ label, value, onChange }) {
  return (
    <label className="pin__field">
      <span>{label}</span>
      <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} autoFocus value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />
    </label>
  );
}

/** The prompt for a locked channel (or a lock setting), whenever one is asked for. */
export default function PinDialog() {
  const { request } = useParental();
  return request ? <Ask key={request.channel?.id || ''} channel={request.channel} /> : null;
}
function Ask({ channel }) {
  const [pin, setValue] = useState('');
  const [wrong, setWrong] = useState('');
  const waiting = () => { const s = pinWait(); return s && `Try again in ${s} s`; };
  const change = (v) => {
    setWrong('');
    setValue(v);
    if (v.length < 4) return;
    const wait = waiting();   // before this try
    if (!submitPin(v)) { setWrong(wait || 'Wrong PIN'); setValue(''); }
  };
  return (
    <Modal title={channel ? `${channel.name} is locked` : 'Enter the PIN'} onClose={cancelPin}>
      <form className="pin" onSubmit={(e) => e.preventDefault()}>
        <PinInput label="Enter the PIN" value={pin} onChange={change} />
        {wrong && <p className="pin__error">{wrong}</p>}
      </form>
    </Modal>
  );
}

/** Setting a PIN: typed, then again to be sure. */
export function NewPin({ onClose }) {
  const [first, setFirst] = useState(null);
  const [pin, setValue] = useState('');
  const [error, setError] = useState('');
  const change = (v) => {
    setError('');
    setValue(v);
    if (v.length < 4) return;
    setValue('');
    if (first == null) setFirst(v);
    else if (v === first) { setPin(v); notify('PIN saved'); onClose(); }
    else { setFirst(null); setError('The PINs don’t match'); }
  };
  return (
    <Modal title="Set PIN" onClose={onClose}>
      <form className="pin" onSubmit={(e) => e.preventDefault()}>
        <PinInput key={first == null ? 'new' : 'repeat'} label={first == null ? 'New PIN' : 'Repeat the new PIN'} value={pin} onChange={change} />
        {error && <p className="pin__error">{error}</p>}
      </form>
    </Modal>
  );
}
