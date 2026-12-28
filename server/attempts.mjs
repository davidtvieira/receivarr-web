// Wrong passwords, counted for a few minutes, so nobody can go on guessing. A login that was right before is never held up
// by them (known() in dispatcharr.mjs): behind a proxy every viewer comes from one address.
const WINDOW_MS = 5 * 60e3, PER_ADDRESS = 20, PER_NAME = 10, MOST = 10000;
const wrong = new Map();   // 'ip …' or 'name …' -> { count, since }

const keys = (ip, name) => [['ip ' + ip, PER_ADDRESS], ['name ' + String(name).slice(0, 200), PER_NAME]];

/** Too many wrong passwords from this address, or for this name? */
export const held = (ip, name) => keys(ip, name).some(([key, most]) => {
  const w = wrong.get(key);
  return !!w && Date.now() - w.since < WINDOW_MS && w.count >= most;
});

export function failed(ip, name) {
  if (wrong.size > MOST) for (const [key, w] of wrong) if (Date.now() - w.since >= WINDOW_MS || wrong.size > MOST) wrong.delete(key);
  for (const [key] of keys(ip, name)) {
    const w = wrong.get(key);
    if (w && Date.now() - w.since < WINDOW_MS) w.count += 1; else wrong.set(key, { count: 1, since: Date.now() });
  }
}

export const TOO_MANY = 'Too many wrong passwords. Try again in a few minutes.';
