import { Checklist, KeyIcon, LockIcon, LockOpen } from '../../components/ui/Icons.jsx';
import { useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import Switch from '../../components/ui/Switch.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { Section, Setting } from '../settings/parts.jsx';
import { NewPin } from './PinDialog.jsx';
import { ask, setAllUnlocked, setLocked, setPin, useParental } from '../../lib/parental.js';
import { fold } from '../../lib/format.js';
import { notify } from '../../lib/notify.js';

export default function ParentalSettings({ channels }) {
  const { pin, locked, allUnlocked } = useParental();
  const [dialog, setDialog] = useState(null);   // 'new' | 'locked'
  // Changing the lock asks for the PIN first.
  const guarded = (then) => () => ask().then((ok) => ok && then());
  const count = channels.filter((c) => locked.includes(c.id)).length;
  return (
    <Section title="Parental control">
      <Setting name="PIN" note={pin ? 'A 4-digit PIN for locked channels, in this browser only.' : 'No PIN set.'}>
        {pin ? (<>
          <Button variant="action" onClick={guarded(() => setDialog('new'))} icon={<KeyIcon size={16} />}>Change</Button>
          <Button variant="action" onClick={guarded(() => { setPin(null); notify('PIN removed'); })} icon={<LockOpen size={16} />}>Remove</Button>
        </>) : <Button variant="action" onClick={() => setDialog('new')} icon={<LockIcon size={16} />}>Set PIN</Button>}
      </Setting>
      {pin && (<>
        <Setting name="Locked channels" note={`${count} locked`}><Button variant="action" onClick={guarded(() => setDialog('locked'))} icon={<Checklist size={16} />}>Choose</Button></Setting>
        <Setting name="Unlock all" note={allUnlocked ? 'Unlocked until the page is closed.' : 'Locked channels play without the PIN until the page is closed.'}>
          {allUnlocked ? <Button variant="action" onClick={() => setAllUnlocked(false)} icon={<LockIcon size={16} />}>Lock again</Button> : <Button variant="action" onClick={guarded(() => setAllUnlocked(true))} icon={<LockOpen size={16} />}>Unlock</Button>}
        </Setting>
      </>)}
      {dialog === 'new' && <NewPin onClose={() => setDialog(null)} />}
      {dialog === 'locked' && <LockedPicker channels={channels} locked={locked} onClose={() => setDialog(null)} />}
    </Section>
  );
}

function LockedPicker({ channels, locked, onClose }) {
  const [q, setQ] = useState('');
  const needle = fold(q.trim());
  return (
    <Modal title="Locked channels" onClose={onClose}>
      <div className="pin__picker">
        <input type="search" className="pin__search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search channels" />
        <div className="pin__list">
          {channels.filter((c) => !needle || fold(c.name).includes(needle)).map((c) => (
            <label key={c.id} className="pin__row">
              <span translate="no">{c.name}</span>
              <Switch on={locked.includes(c.id)} onChange={(on) => setLocked(c.id, on)} />
            </label>
          ))}
        </div>
      </div>
    </Modal>
  );
}
