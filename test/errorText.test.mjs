// The general error texts: the right one for what happened, each with its Portuguese.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorText, statusError } from '../src/lib/errorText.js';
import { PT, ptPatterns } from '../src/lib/i18n.pt.js';

test('an error is told in a few words', () => {
  const said = (status, own) => errorText(statusError('x', status), own);
  assert.equal(said(404), 'Not found');
  assert.equal(said(500), 'Server error');
  assert.equal(said(503), 'Server unavailable');
  assert.equal(said(520), 'Server error');
  assert.equal(said(418), 'That didn’t work');
  assert.equal(said(403, { 403: 'No permission to record' }), 'No permission to record');
  assert.equal(errorText(new TypeError('Failed to fetch')), 'No connection');
});

test('every one of them is translated, also behind what failed', () => {
  for (const s of [400, 401, 403, 404, 408, 418, 429, 500, 502, 503, 504]) assert.ok(PT[errorText(statusError('', s))], `${s} has no Portuguese`);
  const tr = (x) => PT[x] ?? x, full = 'Couldn’t update the guide · Server error';
  const [re, to] = ptPatterns(tr).find(([r]) => r.test(full));
  assert.equal(full.replace(re, to), 'Falha ao atualizar o guia · Erro do servidor');
});
