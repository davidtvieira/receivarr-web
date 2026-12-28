// Server deinterlacing with a stand-in for ffmpeg: one job per channel, joined only by who may watch it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dispatcharr, listen } from './fake.mjs';

let back, web;
before(async () => {
  back = await listen(dispatcharr);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-tc-')), ffmpeg = path.join(dir, 'ffmpeg');
  fs.writeFileSync(ffmpeg, '#!/bin/sh\nwhile :; do head -c 1880 /dev/zero || exit; sleep 0.1; done\n', { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'gpu'), '');
  Object.assign(process.env, {
    DISPATCHARR_URL: back.url, COMPANION_URL: '', WEB_DIR: dir, DATA_DIR: path.join(dir, 'data'), LOG_REQUESTS: 'false',
    DEINTERLACE_SERVER: 'true', GPU_DEVICE: path.join(dir, 'gpu'), FFMPEG: ffmpeg,
  });
  web = await listen((await import('../server/app.mjs')).handler);
});
after(async () => { web.stop(); back.stop(); const { stopAll } = await import('../server/transcode.mjs'); stopAll(); });

test('a channel somebody else is watching is not joined by an account that may not watch it', async () => {
  const open = [];
  const watch = async (u, id) => { const stop = new AbortController(); open.push(stop); return (await fetch(`${web.url}/tc/live/${u}/secret/${id}.ts`, { signal: stop.signal })).status; };
  assert.equal(await watch('ana', 1), 200);
  assert.equal(await watch('rui', 1), 503);   // the player then asks Dispatcharr itself, which refuses
  assert.equal((await fetch(`${web.url}/tc/live/rui/secret/1.ts`, { method: 'HEAD' })).status, 503);
  assert.equal(await watch('eva', 1), 200);
  assert.equal(await watch('ana', 1), 200);
  const { activeCount } = await import('../server/transcode.mjs');
  assert.equal(activeCount(), 1);
  for (const stop of open) stop.abort();
});
