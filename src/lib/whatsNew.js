import { LS } from './storage.js';

// "What's new": written again, with its version, for each release. Shown once after an update, never to somebody new.
export const NEWS_VERSION = '0.1.2';
export const NEWS = [
  'The bar under the picture shows how far you are from live.',
  'Favourite categories missing from the guide turn grey, and all of them can be cleared.',
  'While the page opens, it says what it is loading.',
];
/** With a playlist, this server fetches everything, so it can say it is another player. */
export const NEWS_M3U = ['The server can tell your provider it is another player: Settings, Player, User agent.'];

/** Whether to show it now. `fresh`: just signed in; with nothing remembered here, that is a first visit. */
export function newsToShow(fresh) {
  const seen = LS.get('seenNews', null);
  if (seen === NEWS_VERSION) return false;
  if (seen === null && fresh) { newsSeen(); return false; }
  return true;
}
export const newsSeen = () => LS.set('seenNews', NEWS_VERSION);
