// USER_AGENT set on the server: always used, whatever a viewer chose.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dispatcharr, listen } from './fake.mjs';

let back, web;
before(async () => {
  back = await listen(dispatcharr);
  Object.assign(process.env, { DISPATCHARR_URL: back.url, COMPANION_URL: '', USER_AGENT: 'House player', LOG_REQUESTS: 'false' });
  web = await listen((await import('../server/app.mjs')).handler);
});
after(() => { web.stop(); back.stop(); });

test('USER_AGENT wins, and the page is told there is nothing to choose', async () => {
  const r = await fetch(web.url + '/api/agent', { headers: { cookie: 'agent=My%20player' } });
  assert.equal(await r.json(), 'House player');
  assert.equal((await (await fetch(web.url + '/config.json')).json()).agent, false);
});
