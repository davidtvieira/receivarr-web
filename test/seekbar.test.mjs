import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barSpan } from '../src/features/player/playback/barSpan.js';

const progs = [{ s: 0, e: 100 }, { s: 100, e: 200 }];

test('with a guide the bar is as long as the programme, live or gone back into', () => {
  assert.deepEqual(barSpan({ progs, archive: true, pos: 150, live: 150, windowMs: 1000 }), { from: 100, to: 200, low: 100, programme: true });
  assert.deepEqual(barSpan({ progs, archive: true, pos: 50, live: 150, windowMs: 1000 }), { from: 0, to: 100, low: 0, programme: true });
});

test('what the provider no longer keeps cannot be dragged to', () => {
  assert.equal(barSpan({ progs, archive: true, pos: 150, live: 150, windowMs: 20 }).low, 130);
});

test('with no programme to go by, live is at the far right', () => {
  for (const guide of [[], undefined, [{ s: 0, e: 100 }]]) assert.deepEqual(barSpan({ progs: guide, archive: true, pos: 150, live: 150, windowMs: 60 }), { from: 90, to: 150, low: 90, programme: false });
  assert.equal(barSpan({ progs, archive: false, pos: 140, live: 150, windowMs: 60 }).to, 150);   // held in the browser only
});
