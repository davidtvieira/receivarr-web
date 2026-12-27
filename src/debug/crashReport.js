// What a viewer can copy after a crash and send on. Addresses and logins are blanked; nothing leaves by itself.
const RULES = [
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s"')\]]+/gi, (url) => '<address>' + (/:\d+:\d+$/.exec(url)?.[0] || '')],   // keeps a stack's line:column
  [/\/(live|timeshift|movie|series)\/[^/\s]+\/[^/\s]+/g, '/$1/<login>'],
  [/\b(username|password|user|pass|token|key)=[^&\s"']+/gi, '$1=<hidden>'],
  [/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>'],
  [/\b(\d{1,3}\.){3}\d{1,3}(:\d+)?\b/g, '<ip>'],
];

export function scrub(text, secrets = []) {
  let out = RULES.reduce((s, [re, to]) => s.replace(re, to), text);
  for (const s of secrets) if (s && s.length >= 3) out = out.split(s).join('<hidden>');
  return out;
}

export function crashReport({ error, componentStack, version, agent, time = new Date() }, secrets) {
  return scrub([
    `Receivarr web ${version} · ${agent}`,
    time.toISOString(),
    '',
    String(error?.stack || error?.message || error),
    componentStack || '',
  ].join('\n'), secrets).slice(0, 16000);
}
