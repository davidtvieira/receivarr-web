// The browser never keeps a password. Signing in, it hands it to POST /seal and keeps the pass it gets back: the password,
// encrypted with a key only this server has (DATA_DIR/key). It sends the pass where the password would go, and it is opened here,
// before anything else reads the request. The key stays the same after a restart, so nobody has to sign in again; without
// it (another DATA_DIR) every pass is worthless and the viewers sign in once more.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.mjs';

const PREFIX = 's1.', FILE = path.join(DATA_DIR, 'key');

function readKey() {
  const saved = () => { const k = Buffer.from(fs.readFileSync(FILE, 'utf8').trim(), 'base64'); if (k.length !== 32) throw new Error('not a key'); return k; };
  try { return saved(); } catch { /* the first start */ }
  const key = randomBytes(32);
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, key.toString('base64'), { mode: 0o600 });
  } catch (e) { console.warn(`The key for sign-ins could not be saved in ${DATA_DIR} (${e.code}): viewers sign in again after a restart`); }
  return key;
}
const KEY = readKey();

export const isPass = (p) => typeof p === 'string' && p.startsWith(PREFIX);

export function seal(password) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', KEY, iv);
  const text = Buffer.concat([c.update(password, 'utf8'), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), text]).toString('base64url');
}

/** The password in a pass; null when it isn't one of this server's. */
export function open(pass) {
  try {
    const b = Buffer.from(pass.slice(PREFIX.length), 'base64url');
    const d = createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}

const IN_PATH = /^((?:\/tc)?\/(?:live|timeshift)\/[^/?]+\/)(s1\.[\w-]+)(?=\/)/;
const IN_QUERY = /([?&]password=)(s1\.[\w-]+)(?=&|$)/;
const IN_LOGO = /([?&]k=)(s1\.[\w-]+)(?=&|$)/;

/** Puts the password back into a request's address, where the browser sent a pass (kept as req.pass). False when it can't be opened. */
export function openAddress(req) {
  const where = /^\/(player_api|xmltv)\.php\?/.test(req.url) ? IN_QUERY : req.url.startsWith('/m3u/logo/') ? IN_LOGO : IN_PATH;
  const m = where.exec(req.url);
  if (!m) return true;
  const password = open(m[2]);
  if (password === null) return false;
  req.pass = m[2];
  req.url = req.url.slice(0, m.index) + m[1] + encodeURIComponent(password) + req.url.slice(m.index + m[0].length);
  return true;
}

/** What Dispatcharr says of an account, without the password it repeats. */
export function withoutPassword(text, req) {
  const m = /[?&]password=([^&]*)/.exec(req.url);
  let inPath;
  try { inPath = '/' + encodeURIComponent(decodeURIComponent(m[1])) + '/'; } catch { return '{}'; }
  return JSON.stringify(JSON.parse(text, (k, v) => (k === 'password' ? undefined : typeof v === 'string' ? v.replaceAll(inPath, `/${req.pass}/`) : v)));
}
