// The viewer's session with this app's server for Dispatcharr's web API (server/session.mjs). The server logs in to
// Dispatcharr with the same name and password as the Xtream login; Dispatcharr says what this person may use there.
// Asked once per page load and shared: { token, level: 0 | 1 | 10, dvr: 'none' | 'view' | 'manage', account }, token null = no web login
// (mismatch: because the Dispatcharr password is not the XC one; signedOut: the server can't open the saved pass).
/** On window: the account page asked again, so what this viewer may use can have changed. */
export const SESSION_EVENT = 'receivarr:session';

let current = null;   // { u, promise }

/** `fresh`: the viewer signed in or asked (Refresh, Try again): Dispatcharr checks the password again. Opening the page does not.
 *  `wait`: no real answer is asked for again in the background; without it, the caller says so (`uncertain`). */
export function apiSession(cred, fresh, wait = true) {
  if (!fresh && current?.u === cred.u) return current.promise;
  // retry: Dispatcharr was rate-limiting logins (3 a minute for the whole server): ask again in a few seconds (up to 6
  // times) rather than take this viewer for one without a web login.
  const ask = (n) => fetch('/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ u: cred.u, p: cred.p, check: !!fresh }) })
    .then((r) => (r.ok ? r.json() : { token: null, retry: true })).catch(() => ({ token: null, retry: true }))
    .then((s) => (s.retry && wait && n < 6 ? new Promise((ok) => setTimeout(() => ok(ask(n + 1)), 10000)) : s));
  const promise = ask(0)
    .then((s) => {
      const out = { uncertain: !s.token && !!s.retry, token: s.token || null, level: s.level ?? 0, dvr: s.token ? s.dvr || 'none' : 'none', account: s.account || null, mismatch: !s.token && !!s.mismatch, signedOut: !!s.signedOut };
      if (out.uncertain && current?.promise === promise) current = null;   // not an answer: ask again next time
      return out;
    });
  current = { u: cred.u, promise };
  return promise;
}

// fetch() with the session token; signs in again once if the server forgot it (restart), never when there was none: that
// password was just refused.
export async function apiFetch(cred, url, opts = {}) {
  const go = async (session) => {
    const { token } = await session;
    return fetch(url, { ...opts, headers: { ...(opts.headers || {}), ...(token ? { authorization: 'Bearer ' + token } : {}) } });
  };
  const used = apiSession(cred);
  const r = await go(used);
  if (r.status !== 401 || !(await used).token) return r;
  if (current?.promise === used) current = null;   // requests refused together share one new sign-in
  return go(apiSession(cred));
}
