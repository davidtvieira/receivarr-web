// Asking the rest of the web for something a viewer or a playlist names (Simple mode): never this machine or the home network,
// unless PRIVATE_SOURCES says so. The name is looked up and the address behind it is checked as each connection is made,
// redirects too, so a public name that leads home doesn't help.
import { AsyncLocalStorage } from 'node:async_hooks';
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { pipeline, Readable } from 'node:stream';
import zlib from 'node:zlib';
import { PRIVATE_SOURCES, USER_AGENT, VERSION } from './config.mjs';

/** The User-Agent the viewer being answered chose in Settings; '' for none. */
export const chosenAgent = new AsyncLocalStorage();

/** Who this server says it is, to Dispatcharr and to providers: always USER_AGENT when that is set, else what the viewer chose. */
export const userAgent = () => USER_AGENT || chosenAgent.getStore() || `Receivarr/${VERSION}`;

/** The choice a request brings: its cookie, or its address when it comes from this server's own ffmpeg. */
export function agentOf(req) {
  if (USER_AGENT) return '';
  const said = new URL(req.url, 'http://x').searchParams.get('a') || /(?:^|;\s*)agent=([^;]*)/.exec(req.headers.cookie || '')?.[1] || '';
  let agent;
  try { agent = decodeURIComponent(said); } catch { return ''; }
  return /^[\x20-\x7e]{1,300}$/.test(agent) ? agent : '';
}

const home = new net.BlockList();
for (const [address, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) home.addSubnet(address, bits, 'ipv4');
// 64:ff9b:: and 2002:: carry an IPv4 address inside, which could be any of the above.
for (const [address, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2002::', 16]]) home.addSubnet(address, bits, 'ipv6');

/** Is this IP address one of the home network, this machine or a private network such as Tailscale's? */
export const isPrivate = (ip) => !net.isIP(ip) || home.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');

const refusal = () => Object.assign(new Error('That address is on a private network, which this server does not open (PRIVATE_SOURCES)'), { code: 'EPRIVATE' });

function lookup(name, options, done) {
  dns.lookup(name, { ...options, all: true }, (err, found) => {
    if (err) return done(err);
    if (!PRIVATE_SOURCES && (!found.length || found.some((a) => isPrivate(a.address)))) return done(refusal());
    return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
  });
}

function once(url, headers, signal) {
  return new Promise((ok, fail) => {
    if (!/^https?:$/.test(url.protocol)) return fail(new Error('Not a web address'));
    const literal = url.hostname.replace(/^\[|\]$/g, '');
    if (!PRIVATE_SOURCES && net.isIP(literal) && isPrivate(literal)) return fail(refusal());
    return (url.protocol === 'https:' ? https : http).get(url, { headers, signal, agent: false, lookup }, ok).on('error', fail);
  });
}

const DECODERS = { gzip: zlib.createGunzip, 'x-gzip': zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress };

/** GET `url`: { status, ok, url (after redirects), headers, body }, `body` a stream. Fails when it leads to a private network. */
export async function outside(url, { headers = {}, signal } = {}) {
  let at = new URL(url);
  for (let hops = 0; hops < 6; hops++) {
    const res = await once(at, { 'user-agent': userAgent(), ...headers }, signal);
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.destroy();
      at = new URL(res.headers.location, at);
      continue;
    }
    const decoder = DECODERS[res.headers['content-encoding']?.trim().toLowerCase()];
    const h = { ...res.headers };
    if (decoder) { delete h['content-encoding']; delete h['content-length']; }
    return { status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300, url: at.href, headers: h, body: decoder ? pipeline(res, decoder(), () => {}) : res };
  }
  throw new Error('Too many redirects');
}

/** A stream as text, unpacked when it is a gzip file (by its first bytes). Fails past `most` bytes, counted unpacked: a small
 *  file can unpack to any size. */
export async function textOf(stream, most) {
  const parts = stream[Symbol.asyncIterator]();
  let first = Buffer.alloc(0);
  while (first.length < 2) {
    const { value, done } = await parts.next();
    if (done) break;
    first = Buffer.concat([first, value]);
  }
  async function* whole() { yield first; yield* { [Symbol.asyncIterator]: () => parts }; }
  const packed = first[0] === 0x1f && first[1] === 0x8b;
  const got = [];
  let size = 0;
  try {
    for await (const part of packed ? pipeline(Readable.from(whole()), zlib.createGunzip(), () => {}) : whole()) {
      size += part.length;
      if (size > most) throw new Error(`The file is too large (over ${Math.round(most / 1e6)} MB)`);
      got.push(part);
    }
  } finally { stream.destroy(); }
  return Buffer.concat(got).toString('utf8');
}
