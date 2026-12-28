/** Can others on the network read what this page sends? Yes over http, but not on this very machine, nor over Tailscale, which
 *  encrypts by itself. */
export function plainHttp({ protocol, hostname }) {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (protocol !== 'http:' || host === 'localhost' || host.endsWith('.localhost') || host === '::1' || /^127\./.test(host)) return false;
  const [a, b] = /^\d+\.\d+\.\d+\.\d+$/.test(host) ? host.split('.').map(Number) : [];
  return !(host.endsWith('.ts.net') || (a === 100 && b >= 64 && b < 128) || host.startsWith('fd7a:115c:a1e0:'));
}
