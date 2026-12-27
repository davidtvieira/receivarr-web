import { useEffect, useState } from 'react';

// Current time in ms, refreshed every minute.
export function useNow(intervalMs = 60000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(t); }, [intervalMs]);
  return now;
}
