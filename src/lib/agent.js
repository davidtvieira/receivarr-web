import { getPref } from './prefs.js';

// Who the server says it is to Dispatcharr, or to the provider in Simple mode. The choice goes with every request as a cookie,
// as video and pictures can't carry anything else. None: Receivarr. With USER_AGENT in .env that is always used, and there is no choice.
export const AGENTS = [['receivarr', 'Receivarr'], ['vlc', 'VLC'], ['firefox', 'Firefox'], ['custom', 'Custom']];
const SAID = { vlc: 'VLC/3.0.21 LibVLC/3.0.21', firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0' };

export const agentHeader = (kind, custom) => (kind === 'custom' ? custom.replace(/[^\x20-\x7e]/g, '').trim().slice(0, 300) : SAID[kind] || '');

export function applyAgent() {
  const said = agentHeader(getPref('agent'), getPref('agentCustom'));
  document.cookie = `agent=${encodeURIComponent(said)}; path=/; SameSite=Strict; max-age=${said ? 31536000 : 0}`;
}
