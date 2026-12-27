import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crashReport, scrub } from '../src/debug/crashReport.js';

test('a crash report gives away no address or login', () => {
  const out = scrub('GET http://tv.example.com/live/maria/s3cret/1.ts from 192.168.1.4 by me@example.org, password=s3cret for maria', ['maria']);
  for (const leak of ['maria', 's3cret', 'example', '192.168']) assert.ok(!out.includes(leak), leak + ' in ' + out);
});

test('it names the version and browser, and keeps where the error was', () => {
  const error = { stack: 'TypeError: boom\n    at Home (https://x.example/assets/index.js:12:34)' };
  const out = crashReport({ error, version: '1.2', agent: 'Firefox', time: new Date(0) });
  assert.match(out, /^Receivarr web 1\.2 · Firefox\n1970-01-01/);
  assert.match(out, /TypeError: boom/);
  assert.match(out, /<address>:12:34/);
});
