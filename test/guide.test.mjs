import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeGuide } from '../src/lib/mergeGuide.js';

const at = (s, title) => ({ s, e: s + 10, title });

test('a new guide adds to the old one without dropping it', () => {
  const old = new Map([['1', [at(0, 'too old'), at(20, 'earlier'), at(30, 'replaced')]], ['2', [at(30, 'kept')]]]);
  const merged = mergeGuide(old, new Map([['1', [at(30, 'new')]]]), 15);
  assert.deepEqual(merged.get('1').map((p) => p.title), ['earlier', 'new']);
  assert.deepEqual(merged.get('2').map((p) => p.title), ['kept']);
});
