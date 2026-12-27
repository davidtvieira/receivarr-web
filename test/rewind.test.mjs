import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampToBuffer, keepSeconds, trackLive } from '../src/features/player/playback/localRewind.js';

test('keeps what was asked while it fits the browser, less at high bitrates', () => {
  assert.equal(keepSeconds(120, 5, 4000, 120e6), 120);
  assert.equal(keepSeconds(300, 0, 8000, 120e6), 120);
  assert.equal(keepSeconds(300, 500, 8000, 120e6), 15);
});

const look = (steps) => steps.reduce((s, [time, end, paused = false]) => trackLive(s, { time, end, paused }), null);

test('video waiting ahead of the picture is still live', () => {
  assert.equal(look([[0, 12], [1, 14], [2, 15]]).lag, 0);
});

test('jumping back or pausing puts the viewer behind, by what is beyond the usual margin', () => {
  assert.equal(look([[50, 51], [46, 52]]).lag, 5);
  assert.equal(look([[50, 51], [50, 56, true], [51, 61]]).lag, 9);
});

test('back at the edge, or after the stream starts again, is live', () => {
  assert.equal(look([[50, 51], [40, 52], [52.5, 53]]).lag, 0);
  assert.equal(look([[50, 51], [40, 52], [0, 2]]).lag, 0);
});

test('a jump lands inside what is buffered', () => {
  assert.equal(clampToBuffer([[10, 20], [30, 40]], 5), 10.5);
  assert.equal(clampToBuffer([[10, 20], [30, 40]], 28), 30.5);
  assert.equal(clampToBuffer([[10, 20]], 15), 15);
});
