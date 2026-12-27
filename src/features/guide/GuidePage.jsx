import { useEffect, useMemo, useState } from 'react';
import { fold } from '../../lib/format.js';
import Guide from './Guide.jsx';
import GuideToolbar from './GuideToolbar.jsx';

const MAX_ROWS_SHOWN = 300;

// The Guide page: search and filters on top, the channel and programme timeline under it, using the full height.
export default function GuidePage({ guideRef, filter, groups, total, selId, epg, favs, onToggleFav, onPick, onInfo, now, error }) {
  // Opening the guide shows the channel being watched.
  useEffect(() => { guideRef.current?.toChannel(selId); }, [selId, total, filter.visible.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  // While searching: every programme that matches and hasn't ended, channel by channel in the order shown, in time order.
  // Enter jumps to the next one (Shift+Enter: the previous one), scrolling the guide to it.
  const query = fold(filter.q.trim());
  const results = useMemo(() => {
    if (!query) return [];
    const out = [];
    for (const c of filter.visible.slice(0, MAX_ROWS_SHOWN)) {
      for (const p of epg.progsFor(c.id)) if (p.e > now && fold(p.title).includes(query)) out.push({ id: c.id, s: p.s });
    }
    return out;
  }, [query, filter.visible, epg, now]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [at, setAt] = useState(-1);
  // A new search: highlight and scroll to the first match once typing pauses.
  const first = results[0];
  useEffect(() => {
    setAt(-1);
    if (!first) return undefined;
    const t = setTimeout(() => { setAt(0); guideRef.current?.toProgramme(first.id, first.s); }, 350);
    return () => clearTimeout(t);
  }, [query, first?.id, first?.s]);   // eslint-disable-line react-hooks/exhaustive-deps
  const step = (dir) => {
    if (!results.length) return;
    const i = at < 0 ? (dir > 0 ? 0 : results.length - 1) : (at + dir + results.length) % results.length;
    setAt(i);
    guideRef.current?.toProgramme(results[i].id, results[i].s);
  };
  const current = at >= 0 ? results[at] : null;
  return (
    <div className="guidepage">
      <GuideToolbar filter={filter} groups={groups} count={Math.min(filter.visible.length, MAX_ROWS_SHOWN)} total={total} results={results.length} at={at} onStep={step}
        onEarlier={() => guideRef.current?.by(-180)} onNow={() => guideRef.current?.toNow()} onLater={() => guideRef.current?.by(180)} />
      <Guide ref={guideRef} channels={filter.visible} selectedId={selId} progsFor={epg.progsFor} query={query} current={current}
        favs={favs} onToggleFav={onToggleFav} onPick={onPick} onInfo={onInfo} now={now} loadError={error} />
    </div>
  );
}
