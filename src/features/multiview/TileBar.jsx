import ChannelLogo from '../../components/ChannelLogo.jsx';
import { Close, Muted, Volume } from '../../components/ui/Icons.jsx';

// What is over a small picture-in-picture screen, placed as on the phone app: the channel's logo top left, the sound
// toggle top right (the only way to choose which screen is heard; on the one already heard it mutes everything) and an X
// at the bottom. The buttons show on hover and keyboard focus; a click anywhere else swaps the screen with the big one.
export default function TileBar({ channel, audio, onAudio, onRemove }) {
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
  return (
    <div className='mv__bar'>
      <span className='mv__logo'>{channel && <ChannelLogo channel={channel} />}</span>
      <button type='button' className={'mv__btn mv__sound' + (audio ? ' is-on' : '')} onClick={stop(onAudio)} aria-pressed={audio}
        aria-label={audio ? 'Mute' : 'Hear this channel'} title={audio ? 'Sound on: click to mute' : 'Hear this channel'}>{audio ? <Volume size={15} /> : <Muted size={15} />}</button>
      {onRemove && <button type='button' className='mv__btn mv__close' onClick={stop(onRemove)} aria-label='Remove from Multiview' title='Remove'><Close size={15} /></button>}
    </div>
  );
}
