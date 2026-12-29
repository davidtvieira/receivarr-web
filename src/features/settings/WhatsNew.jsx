import Modal from '../../components/ui/Modal.jsx';
import Button from '../../components/ui/Button.jsx';
import { Check } from '../../components/ui/Icons.jsx';
import { config } from '../../lib/config.js';
import { NEWS, NEWS_M3U, NEWS_VERSION } from '../../lib/whatsNew.js';

/** What changed in this version. */
export default function WhatsNew({ onClose }) {
  const lines = config.source === 'm3u' ? [...NEWS, ...NEWS_M3U] : NEWS;
  return (
    <Modal title={'What’s new in ' + NEWS_VERSION} onClose={onClose}>
      <ul className="news">{lines.map((line) => <li key={line}>{line}</li>)}</ul>
      <div className="sactions"><Button variant="action" onClick={onClose} icon={<Check size={16} />}>OK</Button></div>
    </Modal>
  );
}
