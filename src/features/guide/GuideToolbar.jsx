import Button from '../../components/ui/Button.jsx';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ClockIcon, Close, Search, Star, StarFilled } from '../../components/ui/Icons.jsx';
import './GuideToolbar.css';

export default function GuideToolbar({ filter, groups, count, total, onEarlier, onNow, onLater, results = 0, at = -1, onStep }) {
  const { q, setQ, group, setGroup, favOnly, setFavOnly, usedGroups } = filter;
  return (
    <div className="toolbar">
      <label className="toolbar__search">
        <Search />
        <input id="search" type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && onStep) { e.preventDefault(); onStep(e.shiftKey ? -1 : 1); } }}
          aria-label="Search channels and programmes" placeholder="Search channels and programmes" />
        <span className="toolbar__count">{q && results > 0 ? (at >= 0 ? `${at + 1} / ${results}` : `${results} found · Enter`) : `${count} of ${total} channels`}</span>
        {q && results > 0 && onStep && (
          <span className="toolbar__steps">
            <button type="button" className="toolbar__step" onClick={() => onStep(-1)} aria-label="Previous result" title="Previous result (Shift+Enter)"><ChevronUp size={16} /></button>
            <button type="button" className="toolbar__step" onClick={() => onStep(1)} aria-label="Next result" title="Next result (Enter)"><ChevronDown size={16} /></button>
          </span>
        )}
        {q && <button type="button" className="toolbar__clear" onClick={() => { setQ(''); document.getElementById('search')?.focus(); }} aria-label="Clear search" title="Clear search"><Close size={16} /></button>}
      </label>
      <select className="toolbar__select" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Group">
        <option value="all">All groups</option>
        {usedGroups.map((g) => <option key={g} value={g}>{groups[g] || 'Group ' + g}</option>)}
      </select>
      <Button active={favOnly} aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)} icon={favOnly ? <StarFilled /> : <Star />}>Favourites</Button>
      <div className="segmented" role="group" aria-label="Guide time">
        <Button variant="ghost" onClick={onEarlier} aria-label="Scroll the guide 3 hours earlier" icon={<ChevronLeft />}>Earlier</Button>
        <Button variant="ghost" onClick={onNow} icon={<ClockIcon size={16} />}>Now</Button>
        <Button variant="ghost" onClick={onLater} aria-label="Scroll the guide 3 hours later">Later<ChevronRight /></Button>
      </div>
    </div>
  );
}
