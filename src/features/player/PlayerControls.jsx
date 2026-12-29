import Button from '../../components/ui/Button.jsx';
import { AirPlay, AspectIcon, CastIcon, Close, Fullscreen, Muted, Rotate, Star, StarFilled, Volume, MiniPlayer } from '../../components/ui/Icons.jsx';
import DeintMenu from './DeintMenu.jsx';
import TrackMenu from './TrackMenu.jsx';

const FIT_LABEL = { fit: 'Fit', fill: 'Fill', stretch: 'Stretch' };

// The bar along the bottom: the seek bar (children) on top, then play, sound and the way back to live on the left,
// and the favourite star and the picture tools on the right. Icons only; names are in the tooltips.
export default function PlayerControls({ paused, muted, volume, onTogglePlay, onToggleMute, onVolume, onPip, onMini, onFullscreen, onRotate, cast, airplay, isFav, onToggleFav, fit, onFit, tracks, onTrack, behind, onLive, dint, onClose, children }) {
  const level = muted ? 0 : volume;
  return (
    <div className="controls">
      {children}
      <div className="controls__row">
        <div className="controls__vol">
          <Button variant="icon" onClick={onToggleMute} aria-label={muted ? 'Unmute' : 'Mute'} title={muted ? 'Unmute (M)' : 'Mute (M)'} icon={muted || volume === 0 ? <Muted /> : <Volume />} />
          <input className="controls__volume range" type="range" min="0" max="1" step="0.05" value={level} onChange={onVolume} aria-label="Volume" style={{ '--fill': level * 100 + '%' }} />
        </div>
        {/* Behind live, the one way back. How far behind is at the end of the seek bar. */}
        {behind && (
          <button type="button" className="controls__time" onClick={onLive} title="Back to live (L)">
            Back to live
          </button>
        )}
        <span className="controls__spacer" />
        {onToggleFav && <Button variant="icon" onClick={onToggleFav} aria-pressed={isFav} aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
          title={isFav ? 'Remove from favourites (S)' : 'Add to favourites (S)'} icon={isFav ? <StarFilled /> : <Star />} />}
        {(tracks?.audio.length > 1 || tracks?.text.length > 0) && <TrackMenu tracks={tracks} onPick={onTrack} />}
        {dint && <DeintMenu mode={dint.mode} onMode={dint.setMode} server={dint.server} />}
        <Button variant="icon" onClick={onFit} aria-label={'Picture size: ' + FIT_LABEL[fit] + '. Change'} title={'Picture size: ' + FIT_LABEL[fit] + ' (A)'} icon={<AspectIcon />} />
        {cast?.available && <Button variant="icon" active={cast.connected} onClick={cast.toggle} aria-label={cast.connected ? 'Stop casting' : 'Cast to a TV'} title={cast.connected ? 'Stop casting' : 'Cast to a TV'} icon={<CastIcon />} />}
        {airplay?.supported && <Button variant="icon" onClick={airplay.show} aria-label="AirPlay" title="AirPlay" icon={<AirPlay />} />}
        {onMini && <Button variant="icon" onClick={onMini} aria-label="Mini player" title="Mini player: keep it playing in the corner while you browse" icon={<MiniPlayer />} />}
        {onRotate && <Button variant="icon" onClick={onRotate} aria-label="Rotate the screen" title="Rotate the screen" icon={<Rotate />} />}
        {onFullscreen && <Button variant="icon" onClick={onFullscreen} aria-label="Fullscreen" title="Fullscreen (F)" icon={<Fullscreen />} />}
        {onClose && <Button variant="icon" onClick={onClose} aria-label="Remove from Multiview" title="Remove from Multiview" icon={<Close />} />}
      </div>
    </div>
  );
}
