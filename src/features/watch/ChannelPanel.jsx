import { useState } from 'react';
import ChannelLogo from '../../components/ChannelLogo.jsx';
import { fmt, fold } from '../../lib/format.js';
import { nextUp, onNow } from '../../lib/programmes.js';
import { History, Search, Star, StarFilled } from '../../components/ui/Icons.jsx';
import { LS } from '../../lib/storage.js';
import './Watch.css';
import { config } from '../../lib/config.js';

// Beside the player: switch channel without leaving it. The last three channels on top, then every channel (or only the favourites), as rows (with a quick filter).
// The row's hover tooltip: only the programme's description (without a leading season/episode line; long ones cut).
// None when there is no description.
function tip(cur) {
  const d = (cur?.description || '').trim().replace(/^S\d+\s*(E\d+)?(\s*[—–-][^\n]*)?[ \t]*(\n|$)/i, '').trim();
  return d ? (d.length > 320 ? d.slice(0, 320).replace(/\s+\S*$/, '') + '…' : d) : undefined;
}

// One row per channel: logo, name, and what is on now (title, times, how far in). Playing: an accent bar on the left; in
// Multiview the screen's number (as on the screen itself) instead.
function Row({ c, progs, now, selected, num, onPick }) {
  const cur = onNow(progs, now), next = nextUp(progs, now);
  const pct = cur ? Math.min(100, Math.max(0, (now - cur.s) / (cur.e - cur.s) * 100)) : 0;
  return (
    <button type="button" className={'crow' + (selected ? ' is-selected' : '')} onClick={() => onPick(c)} title={tip(cur)}>
      <span className="crow__logo"><ChannelLogo channel={c} />{num != null && <span className="crow__num" aria-hidden="true">{num}</span>}</span>
      <span className="crow__text">
        <span className="crow__name">{c.name}{config.catchup && c.archiveDays > 0 && <span className="crow__catchup" role="img" aria-label="Replay available" title="Replay available"><History size={12} /></span>}</span>
        {cur ? <>
          <span className="crow__title">{cur.title}</span>
          <span className="crow__time"><time>{fmt(cur.s)}</time><span className="crow__bar"><i style={{ width: pct + '%' }} /></span><time>{fmt(cur.e)}</time></span>
        </> : <span className="crow__none">No guide information</span>}
      </span>
      {/* What is next, on the right as in Explore's list (only when the panel is wide enough: Watch.css) */}
      {next && <span className="crow__next" title={tip(next) || next.title || ""}><span className="crow__nmeta">Next · {fmt(next.s)}</span><span className="crow__ntitle">{next.title}</span></span>}
    </button>
  );
}

export default function ChannelPanel({ channels, groups, byId, favs, recentIds, playingId, inGrid, progsFor, now, onPick }) {
  const [q, setQ] = useState('');
  // The star beside the filter: list only the favourites (kept per browser).
  const [favOnly, setFavOnlyState] = useState(() => LS.get('cpanelFavOnly', false) === true);
  const setFavOnly = (v) => { setFavOnlyState(v); LS.set('cpanelFavOnly', v); };
  const recent = recentIds.map((id) => byId.get(id)).filter(Boolean).slice(0, 3);   // always on top: the last three
  const needle = fold(q.trim());
  // A category narrows the list (kept per browser); typing looks through every channel.
  const [kept, setKept] = useState(() => LS.get('cpanelGroup', 'all'));
  const used = [...new Set(channels.map((c) => c.gid))].filter(Boolean);
  const group = used.includes(kept) ? kept : 'all';
  const setGroup = (g) => { setKept(g); LS.set('cpanelGroup', g); };
  const inFavs = favOnly ? channels.filter((c) => favs.has(c.id)) : channels;
  const base = needle || group === 'all' ? inFavs : inFavs.filter((c) => c.gid === group);
  // the filter matches the channel name or what is on it now
  const list = needle ? base.filter((c) => fold(c.name).includes(needle) || fold(onNow(progsFor(c.id), now)?.title).includes(needle)) : base;
  // plain: no mark on what is playing (Recent channels: it is always there, at the front)
  const rows = (cs, plain) => (
    <div className="crows">
      {cs.map((c) => <Row key={c.id} c={c} progs={progsFor(c.id)} now={now} onPick={onPick}
        selected={!plain && (inGrid ? inGrid.includes(c.id) : c.id === playingId)} num={!plain && inGrid && inGrid.includes(c.id) ? inGrid.indexOf(c.id) + 1 : null} />)}
    </div>
  );
  return (
    <aside className="cpanel" aria-label="Channels">
      <div className="cpanel__head">
        <label className="cpanel__search">
          <Search size={16} />
          <input id="cpanel-filter" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Channel or programme on now" aria-label="Search channels and programmes on now" />
        </label>
        <button type="button" className={'cpanel__fav' + (favOnly ? ' is-on' : '')} aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}
          aria-label="Only favourites" title={favOnly ? 'Showing only favourites: click to show every channel' : 'Show only favourites'}>
          {favOnly ? <StarFilled size={18} /> : <Star size={18} />}
        </button>
      </div>
      {!needle && used.length > 1 && (
        <div className="cpanel__groups" role="radiogroup" aria-label="Group">
          {['all', ...used].map((g) => (
            <button key={g} type="button" role="radio" aria-checked={g === group} className={'chip' + (g === group ? ' is-on' : '')} onClick={() => setGroup(g)}>
              {g === 'all' ? 'All' : <span translate="no">{groups[g] || 'Group ' + g}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="cpanel__body">
        {!needle && group === 'all' && recent.length > 0 && <section><h3 className="cpanel__h">Recent channels</h3>{rows(recent, true)}</section>}
        <section>
          <h3 className="cpanel__h">{needle ? `Matching · ${list.length}` : favOnly ? 'Favourites' : group === 'all' ? 'All channels' : <span translate="no">{groups[group] || 'Group ' + group}</span>}</h3>
          {list.length ? rows(list) : <p className="muted">{needle ? 'No channels match.' : favOnly ? 'No favourites yet' : 'No channels'}</p>}
        </section>
      </div>
    </aside>
  );
}
