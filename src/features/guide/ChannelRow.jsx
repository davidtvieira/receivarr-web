import { History, Star, StarFilled } from '../../components/ui/Icons.jsx';
import { config } from '../../lib/config.js';
import ChannelLogo from '../../components/ChannelLogo.jsx';
import { fmt, fold } from '../../lib/format.js';
import ProgrammeBlock from './ProgrammeBlock.jsx';

export default function ChannelRow({ channel, selected, fav, onToggleFav, progs, timeline, now, visibleFrom, visibleTo, query, currentS, onPick, onInfo }) {
  const { x, px, start, end, width } = timeline;
  const days = channel.archiveDays;
  // While searching: say whether the programme found is on now or coming up (the first match that hasn't ended).
  const hit = query ? progs.find((p) => p.e > now && fold(p.title).includes(query)) : null;
  const hitLabel = !hit ? '' : hit.s <= now ? 'On now'
    : 'Next · ' + (new Date(hit.s).toDateString() === new Date(now).toDateString() ? '' : new Date(hit.s).toLocaleDateString([], { weekday: 'short' }) + ' ') + fmt(hit.s);
  return (
    <div className={'guide__row' + (selected ? ' is-selected' : '')} data-id={channel.id}>
      <div className="guide__cell">
      <button type="button" className="guide__channel" onClick={() => onPick(channel)} title={channel.name}>
        <ChannelLogo channel={channel} />
        <span className="guide__nm">
          <span className="guide__name">{channel.name}</span>
          {hitLabel && <span className={'guide__hit' + (hit.s <= now ? ' is-now' : '')}>{hitLabel}</span>}
        </span>
        {config.catchup && days > 0 && (
          <span className="guide__catchup" title={`Catch-up: ${days} day${days > 1 ? 's' : ''} back`} role="img" aria-label={`Catch-up available, ${days} days`}><History size={15} /></span>
        )}
      </button>
      <button type="button" className={'guide__fav' + (fav ? ' is-on' : '')} onClick={onToggleFav} aria-pressed={fav}
        aria-label={(fav ? 'Remove ' : 'Add ') + channel.name + (fav ? ' from favourites' : ' to favourites')} title={fav ? 'Remove from favourites' : 'Add to favourites'}>
        {fav ? <StarFilled size={16} /> : <Star size={16} />}
      </button>
      </div>
      <div className="guide__track" style={{ width }}>
        {progs.filter((p) => p.e > visibleFrom && p.s < visibleTo && p.e > start && p.s < end).map((p) => {
          const s = Math.max(p.s, start), e = Math.min(p.e, end);
          const canReplay = config.catchup && p.e <= now && p.archive && days > 0;   // ended, and the provider archived it
          return (
            <ProgrammeBlock key={p.s} prog={p} now={now} canReplay={canReplay} query={query} current={currentS === p.s}
              left={x(s)} width={Math.max((e - s) / 60000 * px - 3, 8)}
              onPick={() => onInfo(channel, p, canReplay)} />
          );
        })}
      </div>
    </div>
  );
}
