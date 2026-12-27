import { LS } from './storage.js';

// Light or dark. With nothing picked yet ("system") it follows the device setting, live; the sun/moon button in the top bar
// picks one and saves it in this browser.
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
export const savedMode = () => { const m = LS.get('mode', 'system'); return m === 'light' || m === 'dark' ? m : 'system'; };
export const resolve = (mode) => (mode === 'system' ? (media?.matches ? 'dark' : 'light') : mode);
export function applyTheme(mode = savedMode()) {
  const theme = resolve(mode);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'light' ? '#f1f3f6' : '#141417');
}
export const onSystemChange = (fn) => { media?.addEventListener('change', fn); return () => media?.removeEventListener('change', fn); };

// The accent colour (buttons, highlights, the Watching bar, the guide's "now"). Picked in the top bar, kept in this browser.
export const ACCENTS = [{ id: 'green', name: 'Dispatcharr' }, { id: 'blue', name: 'Blue', pt: 'Azul' }, { id: 'purple', name: 'Violet', pt: 'Violeta' }, { id: 'orange', name: 'Amber', pt: 'Âmbar' }, { id: 'mono', name: 'Grey', pt: 'Cinzento' }]   // pt: the name in Portuguese (here, not in i18n.pt.js, so a programme called Blue is left alone);
export const savedAccent = () => { const a = LS.get('accent', 'mono'); return ACCENTS.some((x) => x.id === a) ? a : 'mono'; };
export function applyAccent(id = savedAccent()) { document.documentElement.dataset.accent = id; }
