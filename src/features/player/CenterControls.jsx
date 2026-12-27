import { Forward, Pause, Play, Rewind, SkipNext, SkipPrev } from '../../components/ui/Icons.jsx';
import { stepLabel } from '../../lib/prefs.js';

// Previous channel / play-pause / next channel in the middle of the picture. They follow the overlay (Player.css).
export default function CenterControls({ paused, onTogglePlay, onPrev, onNext, step, onRewind, onForward }) {
  // A button that does not apply is shown disabled (at live there is no forward), so play stays in the middle.
  const skips = !!(onRewind || onForward), zaps = !!(onPrev || onNext);
  const inside = step < 60 ? step + 's' : step / 60 + 'm';
  const side = (shown, onClick, label, title, Icon, skip) => shown && <button type="button" className={'player__zap' + (skip ? ' player__skip' : '')} onClick={onClick} disabled={!onClick} aria-label={label} title={title}><Icon size={skip ? 36 : 22} step={skip ? inside : undefined} /></button>;
  return (
    <div className="player__center">
      {side(zaps, onPrev, 'Previous channel', 'Previous channel', SkipPrev)}
      {side(skips, onRewind, 'Rewind', 'Rewind ' + stepLabel(step), Rewind, true)}
      <button type="button" className="player__play" onClick={onTogglePlay} aria-label={paused ? 'Play' : 'Pause'}>
        {paused ? <Play size={34} /> : <Pause size={34} />}
      </button>
      {side(skips, onForward, 'Forward', 'Forward ' + stepLabel(step), Forward, true)}
      {side(zaps, onNext, 'Next channel', 'Next channel', SkipNext)}
    </div>
  );
}
