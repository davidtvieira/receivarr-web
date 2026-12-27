import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumeAt } from '../src/features/player/playback/replayPlace.js';

const replay = { s: Date.parse('2026-11-26T17:30:00Z') };

test('a replay that has to start again goes on from the minute reached', () => {
  assert.equal(resumeAt(replay, 0, 10), 0);
  assert.equal(resumeAt(replay, 0, 754), 720);
  assert.equal(resumeAt(replay, 720, 130), 840);   // and again, from its second stream
});

test('one that starts within a minute never goes back before its start', () => {
  const odd = { s: replay.s + 40e3 };
  assert.equal(resumeAt(odd, 0, 5), 0);
  assert.equal(resumeAt(odd, 0, 65), 20);
});
