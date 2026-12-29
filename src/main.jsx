import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import '@fontsource/roboto/latin-ext-400.css';
import '@fontsource/roboto/latin-ext-500.css';
import '@fontsource/roboto/latin-ext-700.css';
import { createRoot } from 'react-dom/client';
import App from './app/App.jsx';
import { installTooltips } from './lib/Tooltip.js';
installTooltips();   // every title shows in the player's own tooltip
import ErrorBoundary from './debug/ErrorBoundary.jsx';
import DebugPanel from './debug/DebugPanel.jsx';
import { installDebugLog } from './debug/debugLog.js';
import './styles/tokens.css';
import './styles/base.css';
import './styles/motion.css';
import { applyAccent, applyTheme } from './lib/themes.js';
applyTheme(); applyAccent(); applyAnimations();   // before the first paint, so there is no flash of the wrong colour
import { applyAnimations } from './lib/prefs.js';
import { applyAgent } from './lib/agent.js';
import { startI18n, savedLang } from './lib/i18n.js';

import { applySource, config, loadConfig } from './lib/config.js';
import { loadCred, sealSaved } from './lib/dispatcharr/session.js';

import { supportsVersion } from './lib/version.js';
import { notifyWarn } from './lib/notify.js';
import './styles/remote-hover.css';   // generated (scripts/gen-remote-hover.cjs): the selected control looks hovered

// The Dispatcharr version must be the one this build supports (package.json's, via /about.json); another
// version is only warned about, as in the Android apps. Dispatcharr not answering (no version) is left to the app's own errors.
const checkVersion = () => fetch('/about.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));   // here, not in index.html: no inline script may run

Promise.all([loadConfig(), checkVersion(), sealSaved()]).then(([, about]) => {
  applyAgent();
  applySource(loadCred());   // signed in with a playlist: what that cannot do is off
  startI18n(savedLang());   // this browser's pick, else its own language; Portuguese translates the interface text as it appears (English needs nothing)
  if (config.debug) { document.title += ' - debug'; installDebugLog(); }   // DEBUG in .env: the tab says so; log errors and requests
  const bad = about.dispatcharr && about.supported && !supportsVersion(about.dispatcharr, about.supported);
  createRoot(document.getElementById('root')).render(<ErrorBoundary><App />{config.debug && <DebugPanel />}</ErrorBoundary>);
  // once the page's toast is listening
  if (bad) setTimeout(() => notifyWarn(`Dispatcharr ${about.dispatcharr} is untested (recommended: ${about.supported})`, 8000), 1500);
});
