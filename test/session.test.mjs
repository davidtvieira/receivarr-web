import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { apiFetch, apiSession } from '../src/lib/dispatcharr/apiSession.js';

const answer = (body, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => body });

test('a sign-in that got no answer is asked again, not remembered as no access', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  let up = false;
  globalThis.fetch = () => (up ? answer({ token: 't', dvr: 'manage' }) : Promise.reject(new Error('down')));
  const first = apiSession({ u: 'a', p: 'x' });
  for (let i = 0; i < 8; i++) { await new Promise((r) => setImmediate(r)); mock.timers.tick(10000); }
  assert.equal((await first).uncertain, true);
  up = true;
  assert.equal((await apiSession({ u: 'a', p: 'x' })).dvr, 'manage');
  mock.timers.reset();
});

test('requests refused together share one new sign-in', async () => {
  let logins = 0;
  globalThis.fetch = (url, opts) => {
    if (url === '/session') return answer({ token: 't' + ++logins, dvr: 'view' });
    return answer({}, opts.headers.authorization === 'Bearer t1' ? 401 : 200);
  };
  const cred = { u: 'b', p: 'x' };
  const all = await Promise.all([apiFetch(cred, '/a'), apiFetch(cred, '/b'), apiFetch(cred, '/c')]);
  assert.deepEqual(all.map((r) => r.status), [200, 200, 200]);
  assert.equal(logins, 2);
});
