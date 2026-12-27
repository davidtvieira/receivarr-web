// The browser never asks another site for a guide picture.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { config } from '../src/lib/config.js';
import { pictureUrl } from '../src/lib/picture.js';

test('guide pictures come from the companion, or not at all', () => {
  const site = 'https://epg.example/1.jpg';
  config.thumbnails = true;
  assert.equal(pictureUrl(site), '/thumbnail?u=' + encodeURIComponent(site));
  config.thumbnails = false;
  assert.equal(pictureUrl(site), '');
  assert.equal(pictureUrl('//epg.example/1.jpg'), '');
  assert.equal(pictureUrl('/api/vod/vodlogos/1/cache/'), '/api/vod/vodlogos/1/cache/');
  assert.equal(pictureUrl(undefined), '');
});
