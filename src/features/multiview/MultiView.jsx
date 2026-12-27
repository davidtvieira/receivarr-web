import { cloneElement, useEffect, useRef } from 'react';
import { Close } from '../../components/ui/Icons.jsx';
import Player from '../player/Player.jsx';
import TileBar from './TileBar.jsx';
import { useGridFullscreen } from './hooks/useGridFullscreen.js';
import './MultiView.css';

/**
 * The player area: just the normal player while `on` is false, a grid of streams when it is true.
 * Every stream keeps its own player for as long as it is on screen (`keys`, in the order they were made): swapping, closing a
 * screen or leaving Multiview only changes where each one is drawn and which of them is the normal player (the one in place 0),
 * so nothing reconnects. The DOM order never changes (a moved <video> can pause); CSS `order` places the tiles.
 * Every screen is the normal player (name, programme, controls); its mute picks which one is heard. In pip the small screens
 * have their own buttons instead (logo, sound, X), and clicking one swaps it with the big one. While there is room, an empty placeholder tile stands for the next screen (channels come from the channel panel).
 * Layout (picked in the top bar, LayoutPicker; useMultiview keeps it per browser; the watch page moves the channel panel to suit it): grid (arranges itself), row (side by side), column (stacked), pip (the tile with the sound fills the area, the others float small over its corner;
 * click one to swap). In pip the Add channel tile is the last of the small ones. Changing it only moves tiles with CSS, so nothing reloads.
 *
 * Extra screens are the player with `extra` (live only, it retries on its own). They never use the server's ffmpeg
 * (DEINTERLACE_SERVER): a real 1080i channel takes ~2 cores there, so a few tiles would saturate the server and freeze every
 * picture. They play direct; vdeint (on-device shader) is on in server mode too.
 */

// player: what every extra screen's player needs from the page (cred, now, dint, vdeint, progsFor, favs, onToggleFav).
export default function MultiView({ on, first, tiles, keys, solo, audio, max, byId, player, layout, fsRef, onAudio, onPromote, onRemove }) {
  const root = useRef(null);
  const { fs, ui, showUi, toggle: toggleFs } = useGridFullscreen({ rootRef: root, active: on, focus: audio, count: tiles.length, onFocus: onAudio });
  useEffect(() => { if (fsRef) fsRef.current = toggleFs; });   // the top bar's Multiview fullscreen button (LayoutPicker)
  const n = tiles.length + (on && tiles.length < max && !fs ? 1 : 0);
  const lead = layout === 'pip' || audio < 0 ? 0 : audio;   // pip: the big tile (always tile 0); else the one heard (fullscreen button, mini player)
  const cell = (i) => 'mv__tile' + (audio === i ? ' has-audio' : '') + (lead === i ? ' is-lead' : '');
  // A click on a tile: in pip, a small tile swaps in (gets the sound and the big place); otherwise nothing.
  const pick = (i) => (layout === 'pip' && i > 0 ? () => onPromote(i) : undefined);   // swaps it with the big one; its sound goes with it
  const mode = layout;   // picked right after Multiview opens, before a second channel
  // pip: each small tile's place in the row of small ones (right to left), as --pi
  const pipStyle = (i) => (mode === 'pip' && lead !== i ? { '--pi': i < lead ? i : i - 1 } : undefined);
  // Every screen is the normal player; its mute button takes the sound (or, on the screen heard, mutes them all).
  const sound = (i) => ({ muted: audio !== i, toggle: () => onAudio(audio === i ? -1 : i) });
  // Only the small picture-in-picture screens swap the player's controls for a logo, sound and X.
  const bar = (i) => mode === 'pip' && i !== lead && <TileBar channel={byId.get(tiles[i]) || null} audio={audio === i} onAudio={() => onAudio(audio === i ? -1 : i)} onRemove={i > 0 ? () => onRemove(i) : undefined} />;

  // How each stream started: one begun on a small screen stays direct when it takes the big place (and the other way
  // round), or changing places would restart it.
  const born = useRef(new Map());
  const deintFor = (key, id, i) => {
    const k = key + ':' + id;
    if (!born.current.has(k)) born.current.set(k, i === 0);
    return born.current.get(k) ? first.props.deint : false;
  };
  const shown = on && tiles.length ? tiles.map((id, i) => ({ id, i, key: keys[i] })) : [{ id: null, i: 0, key: solo }];
  const screen = ({ id, i, key }) => {
    const deint = deintFor(key, i === 0 ? first.props.channel?.id : id, i);
    if (i === 0) {
      return cloneElement(first, on ? {
        // the main player: its mute takes the sound; in pip its fullscreen shows the whole picture in picture
        deint, soundCtl: sound(0), num: tiles.length > 1 ? 1 : undefined, onFullscreenOverride: toggleFs,
      } : { deint });
    }
    return (
      <Player extra deint={deint} channel={byId.get(id) || null} {...player} progs={player.progsFor(id)} isFav={player.favs.has(id)} onToggleFav={() => player.onToggleFav(id)}
        num={i + 1} onFullscreenOverride={toggleFs} forceMuted={audio !== i} soundCtl={sound(i)} onClose={() => onRemove(i)} />
    );
  };

  return (
    <div className={'mv ' + (on ? 'is-multi is-lay-' + mode : 'is-single') + (fs ? ' is-fs' : '') + (ui ? ' is-ui' : '')} ref={root}
      onPointerMove={fs ? showUi : undefined} onPointerDown={fs ? showUi : undefined}>
      {fs && (   // fullscreen hides the top bar (where the button that opened it is): a way out, shown with the controls
        <button type='button' className='mv__fsx' onClick={toggleFs} aria-label='Exit fullscreen' title='Exit fullscreen (Esc)'><Close size={20} /></button>
      )}
      <div className={on ? `mv__grid mv__grid--${Math.max(1, n)} is-${mode}` : 'mv__solo'} style={on ? { '--n': Math.max(1, n) } : undefined}>
        {[...shown].sort((a, b) => a.key - b.key).map((t) => (
          <div key={t.key} className={on ? cell(t.i) : 'mv__solo-cell'} style={on ? { order: t.i, ...pipStyle(t.i) } : undefined} onClick={on ? pick(t.i) : undefined} hidden={on && !tiles.length}>
            {screen(t)}
            {on && tiles.length > 0 && bar(t.i)}
          </div>
        ))}
        {on && tiles.length < max && !fs && (
          <div className='mv__add' style={{ order: max, ...(mode === 'pip' ? { '--pi': Math.max(0, tiles.length - 1) } : undefined) }} aria-hidden='true'>
            <span>Pick a channel from the list</span>
            <small>{tiles.length}/{max}</small>
          </div>
        )}
      </div>
    </div>
  );
}
