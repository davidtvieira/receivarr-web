import { fmt, fold } from '../../lib/format.js';
import { progHover } from '../../lib/progHover.js';
import { History } from '../../components/ui/Icons.jsx';

export default function ProgrammeBlock({ prog, left, width, now, canReplay, query, current, onPick }) {
  const isNow = prog.s <= now && now < prog.e;
  const past = prog.e <= now;
  const title = (prog.title || '').normalize('NFC'), at = query ? fold(title).indexOf(query) : -1;   // the part of the title that matched the search
  const cls = ['block', at >= 0 && 'is-match', current && 'is-current', isNow && 'is-now', past && 'is-past', canReplay && 'is-replayable'].filter(Boolean).join(' ');
  const inner = (
    <>
      <span className="block__title">{at >= 0 ? <>{title.slice(0, at)}<mark>{title.slice(at, at + query.length)}</mark>{title.slice(at + query.length)}</> : title}</span>
      <span className="block__time">{canReplay && <History size={11} />}{fmt(prog.s)} – {fmt(prog.e)}</span>
    </>
  );
  return (
    <button type="button" className={cls} style={{ left, width }} onClick={onPick} data-s={prog.s} data-e={prog.e}
      title={progHover(prog)}>
      {inner}
    </button>
  );
}
