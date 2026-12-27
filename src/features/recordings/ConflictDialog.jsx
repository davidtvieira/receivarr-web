import { Close, RecordIcon, RefreshIcon, StopIcon } from '../../components/ui/Icons.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Button from '../../components/ui/Button.jsx';

export default function ConflictDialog({ conflict, onStopWatching, onRetry, onCancel, onIgnore }) {
  return (
    <Modal title="A recording can’t start" onClose={onIgnore}>
      <p>{conflict.rec.title}</p>
      <p>{`It’s about to start, but all your streams are in use (${conflict.inUse} of ${conflict.max}). Free one, or it may not record.`}</p>
      <div className="conflict__actions">
        {onStopWatching && <Button variant="action" onClick={onStopWatching} icon={<StopIcon size={14} />}>Stop watching</Button>}
        <Button variant="action" onClick={onRetry} icon={<RefreshIcon size={16} />}>Check again</Button>
        <Button variant="danger" onClick={onCancel} icon={<Close size={16} />}>Cancel recording</Button>
        <Button variant="cancel" onClick={onIgnore} icon={<RecordIcon size={14} />}>Let it try</Button>
      </div>
    </Modal>
  );
}
