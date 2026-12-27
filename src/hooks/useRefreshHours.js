import { config } from '../lib/config.js';
import { usePref } from '../lib/prefs.js';

/** How often the channels and the guide are fetched. Chosen in Settings only when they come straight from the viewer's
 *  provider: with Dispatcharr the schedule that counts is set there. */
export function useRefreshHours() {
  const chosen = usePref('refreshHours');
  return (config.source === 'm3u' && chosen) || config.epg.ttlHours;
}
