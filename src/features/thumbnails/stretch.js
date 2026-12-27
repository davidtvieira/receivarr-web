// How programme pictures are fitted. iptv-epg.org serves widescreen TV stills squeezed into 840x1040; stretching puts
// their proportions back. The size is all there is to go by, so a picture really drawn that shape gets stretched too:
// THUMBNAIL_STRETCH=false in .env turns it off for everyone, and each viewer can in Settings.
import { config } from '../../lib/config.js';

const squeezed = (img) => img.naturalWidth === 840 && img.naturalHeight === 1040;

/** Whether this loaded <img> can be stretched to fill its box (the is-squeezed style, when the viewer has it on). */
export const canStretch = (img) => config.thumbnailStretch && squeezed(img);
