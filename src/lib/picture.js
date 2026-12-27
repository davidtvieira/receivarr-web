import { config } from './config.js';

const elsewhere = (src) => /^(https?:)?\/\//i.test(src);

/** Where to ask for a guide picture. The browser never goes to another site for one: the companion gives it, or there is
 *  none ('': the channel logo shows instead). Only a playlist has nobody to ask but the site itself. */
export function pictureUrl(src) {
  if (!src || !elsewhere(src) || config.source === 'm3u') return src || '';
  return config.thumbnails ? '/thumbnail?u=' + encodeURIComponent(src) : '';
}
