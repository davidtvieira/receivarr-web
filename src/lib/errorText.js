// What went wrong with a request, in a few words anyone understands. The Android apps say the same (core ErrorText.kt).
const BY_STATUS = {
  400: 'Invalid request', 401: 'No permission', 403: 'No permission', 404: 'Not found', 408: 'The server took too long',
  429: 'Too many requests, wait a bit', 500: 'Server error', 502: 'Server unavailable', 503: 'Server unavailable', 504: 'The server took too long',
};

/** An error carrying the answer's status, for errorText. */
export const statusError = (message, status) => Object.assign(new Error(message), { status });

/** `own`: what a status means for this one action, instead of the general text. */
export function errorText(e, own = {}) {
  if (e?.status) return own[e.status] || BY_STATUS[e.status] || (e.status >= 500 ? 'Server error' : 'That didn’t work');
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return 'The server took too long';
  return e instanceof TypeError ? 'No connection' : 'That didn’t work';   // fetch() fails with a TypeError when nothing answers
}
