import { fmt } from '../../lib/format.js';
import { SLOT_MIN } from './constants.js';

const dayLabel = (t) => new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric' });

export default function TimeHeader({ start, end, px }) {
  const slots = [];
  for (let t = start; t < end; t += SLOT_MIN * 60000) slots.push(t);
  return (
    <div className="guide__head">
      <div className="guide__corner">Channel</div>
      {slots.map((t) => {
        const d = new Date(t), midnight = d.getHours() === 0 && d.getMinutes() === 0;
        return <div key={t} className={'guide__slot' + (midnight ? ' is-day' : '')} style={{ width: SLOT_MIN * px }}>{midnight ? dayLabel(t) : fmt(t)}</div>;
      })}
    </div>
  );
}
