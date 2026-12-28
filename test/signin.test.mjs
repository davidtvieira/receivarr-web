// What the sign-in page and the PIN keep in the browser.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };

test('a password saved by an older version is exchanged for a pass', async () => {
  const { loadCred, playlistCred, sealSaved } = await import('../src/lib/dispatcharr/session.js');
  const old = playlistCred('http://tv.example.com:8080/get.php?username=bo&password=hunter2', '');
  kept.set('cred', JSON.stringify({ u: old.u, p: old.p }));
  globalThis.fetch = async () => { throw new Error('down'); };
  await sealSaved();
  assert.equal(loadCred().p, old.p);   // the server is away: the next time
  globalThis.fetch = async (to, { body }) => { assert.equal(JSON.parse(body).p, old.p); return { ok: true, json: async () => ({ p: 's1.pass' }) }; };
  await sealSaved();
  assert.deepEqual(loadCred(), { u: 'bo', p: 's1.pass', playlist: true, host: 'tv.example.com:8080', sealed: true });
  globalThis.fetch = async () => { throw new Error('asked twice'); };
  await sealSaved();
});

test('http is warned about where others could listen', async () => {
  const { plainHttp } = await import('../src/lib/plainHttp.js');
  const at = (x) => plainHttp(new URL(x));
  for (const x of ['http://192.168.1.10:8080', 'http://tv.lan', 'http://100.20.1.1']) assert.equal(at(x), true, x);
  for (const x of ['https://tv.example.com', 'http://localhost:8080', 'http://127.0.0.1', 'http://100.101.2.3:8080', 'http://home.tail1.ts.net']) assert.equal(at(x), false, x);
});

test('wrong PINs in a row make the next one wait, longer each time', async () => {
  mock.timers.enable({ apis: ['Date'], now: 1e12 });
  const { ask, pinWait, setPin, submitPin } = await import('../src/lib/parental.js');
  setPin('1234');
  ask();
  for (let i = 0; i < 4; i++) assert.equal(submitPin('0000'), false);
  assert.equal(pinWait(), 0);
  submitPin('0000');
  assert.equal(pinWait(), 30);
  assert.equal(submitPin('1234'), false);   // right, but too soon
  mock.timers.tick(30e3);
  submitPin('0000');
  assert.equal(pinWait(), 60);
  mock.timers.tick(60e3);
  assert.equal(submitPin('1234'), true);
  assert.equal(pinWait(), 0);
  mock.timers.reset();
});
