// What is sent to the companion of the viewer's settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changes } from '../src/lib/profileDiff.js';

test('only what changed here is sent', () => {
  assert.equal(changes({ theme: 'dark', favs: ['1'] }, { theme: 'dark', favs: ['1'] }).any, false);
  assert.deepEqual(changes({ theme: 'light', favs: [] }, { theme: 'dark', favs: ['1'] }).set, { theme: 'light', favs: [] });
  assert.equal(changes({ theme: 'light' }, {}).any, false);   // first time: the server is asked before anything is sent
});

test('of a history only the new part is sent, and a cleared one as empty', () => {
  assert.deepEqual(changes({ recents: ['3', '1', '2'] }, { recents: ['1', '2'] }).add, { recents: ['3'] });
  assert.deepEqual(changes({ recents: ['2', '1'] }, { recents: ['1', '2'] }).add, { recents: ['2'] });
  assert.deepEqual(changes({ recents: ['1'] }, { recents: [] }).add, { recents: ['1'] });
  assert.deepEqual(changes({ recents: [] }, { recents: ['1'] }), { set: { recents: [] }, add: {}, any: true });
});
