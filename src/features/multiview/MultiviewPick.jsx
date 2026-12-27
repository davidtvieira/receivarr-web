import ChannelLogo from '../../components/ChannelLogo.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { onNow } from '../../lib/programmes.js';
import { t } from '../../lib/i18n.js';
import './MultiviewPick.css';

// A channel picked while every Multiview screen is taken: which one does it replace? The channel (and what is on it) on
// top, then a small copy of the screens arranged in the current layout (pip, row, col, grid), each with its number, logo
// and name. Escape, the X or a click outside: nothing changes.
export default function MultiviewPick({ channel, tiles, byId, layout, progsFor, now, onPlace, onClose }) {
  const cur = onNow(progsFor(channel.id), now);
  const n = tiles.length;
  return (
    <Modal title='Add to Multiview' onClose={onClose}>
      <div className='mvpick'>
        <div className='mvpick__chan'>
          <span className='mvpick__clogo'><ChannelLogo channel={channel} /></span>
          <span className='mvpick__ctext'><b>{channel.name}</b>{cur && <small>{cur.title}</small>}</span>
        </div>
        <h3 className='mvpick__h'>Where should it go?</h3>
        <div className={'mvpick__screens is-' + layout} style={{ '--n': n }}>
          {tiles.map((id, i) => {
            const c = byId.get(id);
            return (
              <button key={id} type='button' className={'mvpick__screen' + (i === 0 ? ' is-main' : '')} style={layout === 'pip' && i > 0 ? { '--pi': i - 1 } : undefined}
                onClick={() => onPlace(i)} title={t('Replace') + ' ' + (c?.name || '')}>
                <span className='mvpick__logo'>{c && <ChannelLogo channel={c} />}</span>
                <span className='mvpick__num'>{i + 1}</span>
                <span className='mvpick__name'>{c?.name || id}</span>
                <span className='mvpick__swap'>Replace</span>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
