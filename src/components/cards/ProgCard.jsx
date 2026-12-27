import { History, InfoIcon, Play } from '../ui/Icons.jsx';
import ChannelLogo from '../ChannelLogo.jsx';
import ProgImage from '../ProgImage.jsx';
import { useState } from 'react';
import { fmt } from '../../lib/format.js';
import { nameHue, useLogoHue } from '../../lib/logoHue.js';
import { progHover } from '../../lib/progHover.js';
import './cards.css';

// A programme as a wide card. The provider sends no artwork, so the picture area is the channel logo on a tinted panel
// (the tint is the logo's main colour, or one worked out from the channel's name when the logo has none). Live programmes show their progress.
// As on the TV app: hover or focus shows a round badge in the middle, Play for what is on now and Info for anything else
// (badge={false}: none, as in the player's schedule row).
// onInfo: for cards on now (Home's On now row, Explore), which has no long press: a round (i) button on the picture opens the programme's
// details while the card itself plays. That card is a div acting as a button, since a button may not hold another.
// onHover(true / false): the pointer (or keyboard focus) entered or left the card.
// A card with no programme shows the channel on hover; otherwise the programme's description (lib/progHover.js).
const hoverText = (prog, channel) => (prog?.title ? progHover(prog) : channel.name);

export default function ProgCard({ channel, prog, now, canReplay, onClick, onInfo, onHover, wide, badge = true }) {
  const hue = useLogoHue(channel.icon);
  const [img, setImg] = useState('none');
  const live = prog && prog.s <= now && now < prog.e;
  const pct = live ? Math.round(((now - prog.s) / (prog.e - prog.s)) * 100) : 0;
  const info = onInfo && prog;
  const Tag = info ? 'div' : 'button';
  const outer = info
    ? { role: 'button', tabIndex: 0, onKeyDown: (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick?.(); } } }
    : { type: 'button' };
  return (
    <Tag {...outer} className={'pcard' + (wide ? ' pcard--wide' : '')} onClick={onClick}
      onMouseEnter={onHover && (() => onHover(true))} onMouseLeave={onHover && (() => onHover(false))} onFocus={onHover && (() => onHover(true))} onBlur={onHover && (() => onHover(false))} title={hoverText(prog, channel)} style={{ '--tint': hue ?? nameHue(channel.name) }}>
      <span className="pcard__slot">
      <span className={'pcard__art' + (img === 'loading' || img === 'ready' ? ' has-image' : '')}>
        <ProgImage src={prog?.image} className="pcard__img" onState={setImg} />
        <span className="pcard__logo"><ChannelLogo channel={channel} /></span>
        {!live && canReplay && <span className="pcard__badge pcard__badge--replay"><History size={12} />Replay</span>}
        {info && <button type="button" className="pcard__info" aria-label="Programme details" title="Programme details" onClick={(e) => { e.stopPropagation(); onInfo(); }}><InfoIcon size={18} /></button>}
        {badge && <span className="pcard__go" aria-hidden="true">{live ? <Play size={22} className="is-play" /> : <InfoIcon size={26} />}</span>}
        {live && <span className="pcard__bar"><i style={{ width: pct + '%' }} /></span>}
      </span>
      </span>
      <span className="pcard__foot">
      <span className="pcard__text">
        <span className="pcard__title">{prog?.title || channel.name}</span>
        <span className="pcard__meta">{prog ? `${fmt(prog.s)} – ${fmt(prog.e)} · ` : ''}{channel.name}</span>
      </span>
      </span>
    </Tag>
  );
}
