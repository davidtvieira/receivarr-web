import Button from '../../components/ui/Button.jsx';
import { ArrowLeft, Close, Grid, SettingsIcon, UserIcon } from '../../components/ui/Icons.jsx';
import LayoutPicker from '../multiview/LayoutPicker.jsx';
import { config } from '../../lib/config.js';
import './Topbar.css';

// The bar over the page: the page title (or, while watching, a back button and the channel), and on the right
// Multiview (watch view only; while it is on, its layout buttons right before it). On phones also
// Account and Settings (the menu has them otherwise).
export default function Topbar({ title, onBack, onClose, multiview, onAccount, onSettings }) {
  return (
    <header className={'topbar' + (onBack ? ' is-watch' : '')}>
      {onBack && <Button variant="icon" onClick={onBack} aria-label="Back" title="Back (the channel keeps playing)" icon={<ArrowLeft />} />}
      <h1 className="topbar__title">{title}</h1>
      {config.debug && <span className="nav__debug topbar__debug">DEBUG</span>}   {/* phones: no menu header there */}
      <span className="topbar__spacer" />
      {multiview && <LayoutPicker open={multiview.on} layout={multiview.layout} max={multiview.max} onLayout={multiview.setLayout} onFullscreen={multiview.fullscreen} />}
      {multiview && <Button variant="icon" active={multiview.on} aria-pressed={multiview.on} onClick={multiview.toggle} aria-label="Multiview" title="Multiview: watch several channels at once" icon={<Grid />} />}
      {onClose && <>   {/* stop watching: at the far end, apart from the Multiview buttons */}
        <span className="topbar__sep" aria-hidden="true" />
        <Button className="topbar__close" onClick={onClose} aria-label="Close the player" title="Close the player (stop watching)" icon={<Close size={16} />}><span className="topbar__close-text">Close</span></Button>
      </>}
      <span className="topbar__phone">
        {config.source !== 'm3u' && <Button variant="icon" onClick={onAccount} aria-label="Account" title="Account" icon={<UserIcon />} />}
        <Button variant="icon" onClick={onSettings} aria-label="Settings" title="Settings" icon={<SettingsIcon />} />
      </span>
    </header>
  );
}
