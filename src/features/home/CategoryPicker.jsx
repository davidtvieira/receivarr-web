import { useMemo, useRef, useState } from 'react';
import Modal from '../../components/ui/Modal.jsx';
import Button, { CancelButton } from '../../components/ui/Button.jsx';
import { fold } from '../../lib/format.js';
import { Check, ChevronDown, ChevronUp, Close, Search as SearchIcon, Star, Trash } from '../../components/ui/Icons.jsx';

const title = (k) => k[0].toUpperCase() + k.slice(1);   // as Explore's rows show them

// Choose favourite programme categories, in order: every distinct category in the guide (all channels' programmes) with a
// search bar, and above it the chosen ones as a list to reorder (drag, or the arrows). The order matters: the first counts
// most (Home.jsx weights them by position). Nothing changes until Save.
export default function CategoryPicker({ channels, progsFor, chosen, onChange, onClose }) {
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState(() => [...chosen]);
  const drag = useRef(null), [dragging, setDragging] = useState(null);   // drag: the index being dragged (follows it as the list reorders); dragging: its name
  // Every category in the guide, with how many programmes carry it (the most common first).
  const all = useMemo(() => {
    const n = new Map();   // lower case → [as the guide first spells it, how many]
    for (const c of channels) for (const p of progsFor(c.id)) for (const k of p.categories || []) {
      const v = k.trim(), low = v.toLowerCase();
      if (v) n.set(low, [n.get(low)?.[0] || v, (n.get(low)?.[1] || 0) + 1]);
    }
    return [...n.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [channels, progsFor]);
  // Chosen, but nothing in the guide has it now: grey, never removed, as it can come back.
  const there = new Set(all.map(([k]) => k.toLowerCase()));
  const missing = (k) => all.length > 0 && !there.has(k.trim().toLowerCase());
  const [clearing, setClearing] = useState(false);
  const set = new Set(draft.map((k) => k.toLowerCase()));
  const needle = fold(q.trim());
  const shown = all.filter(([k]) => !set.has(k.toLowerCase()) && (!needle || fold(k).includes(needle)));   // the chosen ones live in the list above, not here
  const toggle = (k) => setDraft(set.has(k.toLowerCase()) ? draft.filter((x) => x.toLowerCase() !== k.toLowerCase()) : [...draft, k]);
  const move = (from, to) => {
    if (to < 0 || to >= draft.length || from === to) return;
    const next = [...draft]; const [x] = next.splice(from, 1); next.splice(to, 0, x); setDraft(next);
  };
  const changed = draft.join('\n') !== chosen.join('\n');
  return (
    <Modal title="Favourite categories" onClose={onClose}>
      <div className="catpick">
        <p className="catpick__lead">Your categories come first on Home and Explore.</p>

        <div className="catpick__order">
          {draft.length === 0 && <p className="catpick__none">None chosen yet: pick some below.</p>}
          {draft.map((k, i) => (
            // Dragging: the list reorders live as the item passes over the others (showing where it will land), and the
            // dragged item is highlighted; letting go keeps that order.
            <div key={k} className={'catpick__item' + (dragging === k ? ' is-dragging' : '') + (missing(k) ? ' is-missing' : '')} draggable
              onDragStart={(e) => { drag.current = i; setDragging(k); e.dataTransfer.effectAllowed = 'move'; }}
              onDragEnter={() => { if (drag.current != null && drag.current !== i) { move(drag.current, i); drag.current = i; } }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => e.preventDefault()}
              onDragEnd={() => { drag.current = null; setDragging(null); }}>
              <span className="catpick__pos">{i + 1}</span>
              <span className="catpick__name">{title(k)}{missing(k) && <small>Not in the guide now</small>}</span>
              <button type="button" className="catpick__mv" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Move up" title="Move up"><ChevronUp size={16} /></button>
              <button type="button" className="catpick__mv" onClick={() => move(i, i + 1)} disabled={i === draft.length - 1} aria-label="Move down" title="Move down"><ChevronDown size={16} /></button>
              <button type="button" className="catpick__mv" onClick={() => toggle(k)} aria-label="Remove" title="Remove"><Close size={16} /></button>
            </div>
          ))}
        </div>

        <label className="catpick__search">
          <SearchIcon size={16} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search categories" />
        </label>
        <div className="catpick__list" role="list">
          {shown.length === 0 && <p className="catpick__none">{!all.length ? 'The guide has no categories yet' : needle ? 'No category matches' : 'All categories chosen'}</p>}
          {shown.map(([k, n]) => (
            <button key={k} type="button" role="listitem" className="catpick__row" onClick={() => toggle(k)}>
              <Star size={16} />
              <span className="catpick__name">{title(k)}</span>
              <small>{n}</small>
            </button>
          ))}
        </div>

        <div className="catpick__actions">
          {chosen.length > 0 && <Button variant="danger" className="catpick__clear" onClick={() => setClearing(true)} icon={<Trash size={16} />}>Clear categories</Button>}
          <CancelButton onClick={onClose} />
          <Button variant="action" disabled={!changed} onClick={() => { onChange(draft); onClose(); }} icon={<Check size={16} />}>Save</Button>
        </div>
      </div>
      {clearing && (
        <Modal title="Clear categories" onClose={() => setClearing(false)}>
          <p>Removes all your favourite categories, also the grey ones.</p>
          <div className="sactions"><CancelButton onClick={() => setClearing(false)} /><Button variant="danger" onClick={() => { onChange([]); onClose(); }} icon={<Trash size={16} />}>Clear categories</Button></div>
        </Modal>
      )}
    </Modal>
  );
}
