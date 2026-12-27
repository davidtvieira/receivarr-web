// When a subscription ends, in words.
export const day = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const daysLeft = (d) => Math.floor((Date.parse(d) - Date.now()) / 864e5);   // whole days, as Dispatcharr counts them
export function left(d) {
  const n = daysLeft(d);
  if (n < 0) return { text: 'Expired', kind: 'bad' };
  if (n === 0) return { text: 'Ends today', kind: 'bad' };
  return { text: n === 1 ? '1 day left' : `${n} days left`, kind: n < 14 ? 'bad' : n < 45 ? 'warn' : 'ok' };
}
