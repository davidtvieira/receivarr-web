import { forwardRef, useImperativeHandle } from 'react';
import { config } from '../../lib/config.js';
import { fmt } from '../../lib/format.js';
import ChannelRow from './ChannelRow.jsx';
import TimeHeader from './TimeHeader.jsx';
import { MAX_ROWS } from './constants.js';
import { useTimeline } from './useTimeline.js';
import './Guide.css';

// One continuous timeline (past → future) you scroll sideways: wheel/trackpad, touch, drag with the mouse,
// or the Earlier / Now / Later buttons (via the ref).
const Guide = forwardRef(function Guide({ channels, selectedId, progsFor, query, current, favs, onToggleFav, onPick, onInfo, now, loadError }, ref) {
  const timeline = useTimeline(now);
  const { wrap, view, px, start, end, width, handlers, chanW, narrow } = timeline;
  useImperativeHandle(ref, () => timeline.api);

  const rows = channels.slice(0, MAX_ROWS);

  // Only draw programmes near the visible part of the timeline.
  const visibleFrom = start + (view.left - view.w) / px * 60000;
  const visibleTo = start + (view.left + 2 * view.w) / px * 60000;

  return (
    <div className={'guide' + (narrow ? ' is-narrow' : '')} ref={wrap} {...handlers} data-start={start} data-px={px} data-chanw={chanW} style={{ '--chan-w': chanW + 'px' }}>
      <div className="guide__inner" style={{ width: chanW + width }}>
        <TimeHeader start={start} end={end} px={px} />
        {!config.epg.enabled && <p className="guide__empty">The guide is turned off (EPG_ENABLED=false). Channels and playback still work.</p>}
        {loadError && !rows.length && <p className="guide__empty">{`Couldn’t load channels: ${loadError}`}</p>}
        {!loadError && !rows.length && <p className="guide__empty">No channels match.</p>}
        {rows.map((c) => (
          <ChannelRow key={c.id} channel={c} selected={selectedId === c.id} fav={favs.has(c.id)} onToggleFav={() => onToggleFav(c.id)} progs={progsFor(c.id)} timeline={timeline}
            now={now} visibleFrom={visibleFrom} visibleTo={visibleTo} query={query} currentS={current?.id === c.id ? current.s : null} onPick={onPick} onInfo={onInfo} />
        ))}
        {now >= start && now <= end && (
          <div className="guide__now" style={{ left: chanW + timeline.x(now) }}><span>{fmt(now)}</span></div>
        )}
      </div>
    </div>
  );
});

export default Guide;
