import ChannelLogo from '../ChannelLogo.jsx';
import { nameHue, useLogoHue } from '../../lib/logoHue.js';
import './cards.css';

// A channel as a rounded logo tile, with an optional caption under it (its name, or what is on).
// size: 'md' (grids, rows) | 'sm' (the channel panel beside the player).
// hover: the tile's hover text (default: the channel's name), e.g. the description of what is on now.
// badge: a small number over the logo (Multiview: which tile shows this channel; the tile bar has the same number).
export default function ChannelTile({ channel, caption, sub, hover, selected, badge, live, size = 'md', onPick, onHover }) {
  const hue = useLogoHue(channel.icon);
  return (
    <button type="button" className={`ctile ctile--${size}${selected ? ' is-selected' : ''}`} onClick={() => onPick(channel)} onMouseEnter={onHover && (() => onHover(channel))} onFocus={onHover && (() => onHover(channel))} onMouseLeave={onHover && (() => onHover(null))} onBlur={onHover && (() => onHover(null))} title={hover || channel.name} aria-label={channel.name}>
      <span className="ctile__slot">
      <span className="ctile__box" style={{ '--tint': hue ?? nameHue(channel.name) }}>
        <ChannelLogo channel={channel} />
        {live && <span className="ctile__live" aria-label="Playing" />}
        {badge != null && <span className="ctile__num" aria-hidden="true">{badge}</span>}
      </span>
      </span>
      {caption && <span className="ctile__cap">{caption}</span>}
      {sub && <span className="ctile__sub">{sub}</span>}
    </button>
  );
}
