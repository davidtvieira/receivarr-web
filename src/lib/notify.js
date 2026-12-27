// A toast from anywhere (players, hooks) without passing callbacks down: the signed-in screen (src/app/Shell.jsx) shows it.
//   notify('Added to favourites')    confirmation, green, 2.5 s
//   notifyWarn('…')                  something went wrong but the app worked round it, amber, 5 s
//   notifyError('…')                 it failed, red, 6 s
// A warning or an error stays until its time is up or it is tapped; `ms` overrides the time.
const MS = { info: 2500, warn: 5000, error: 6000 };   // as the Android apps (core Toasts.kt)
export const TOAST_EVENT = 'receivarr:toast';
export const notify = (text, { kind = 'info', ms } = {}) =>
  dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { text, kind, ms: ms ?? MS[kind] } }));
export const notifyWarn = (text, ms) => notify(text, { kind: 'warn', ms });
export const notifyError = (text, ms) => notify(text, { kind: 'error', ms });
