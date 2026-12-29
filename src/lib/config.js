// Settings from the server's .env, served at /config.json. Defaults apply if it can't be read (e.g. vite dev).
export const config = { epg: { enabled: true, ttlHours: 2 }, player: { format: 'mpegts', startBufferMs: 500, rewindHours: 6 }, catchup: true, companion: 'none', source: 'dispatcharr', sources: { dispatcharr: true, m3u: false }, agent: true, serverDeint: false, thumbnailStretch: true, thumbnails: false, debug: false, cast: { enabled: false, baseUrl: '' }, guide: { pastHours: 12, futureHours: 24 }, recordings: false, maxRecordings: 0 };

export async function loadConfig() {
  try {
    const r = await fetch('/config.json', { cache: 'no-store' });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
      const j = await r.json();
      config.epg = { ...config.epg, ...j.epg };
      config.player = { ...config.player, ...j.player };
      config.cast = { ...config.cast, ...j.cast };
      config.companion = j.companion || 'none';
      config.sources = { dispatcharr: j.sources?.dispatcharr !== false, m3u: j.sources?.m3u === true };   // how a viewer may sign in (DISPATCHARR_URL set or not)
      config.agent = j.agent !== false;   // false: USER_AGENT in .env is always used
      config.debug = j.debug === true;   // DEBUG in .env
      config.serverDeint = j.serverDeint === true;   // DEINTERLACE_SERVER: the server deinterlaces every channel
      config.thumbnailStretch = j.thumbnailStretch !== false;   // THUMBNAIL_STRETCH in .env
      config.thumbnails = j.thumbnails === true;   // the companion keeps the guide's pictures
      config.catchup = j.catchup ?? config.catchup;
      config.guide = { ...config.guide, ...j.guide };
      config.recordings = j.recordings === true;   // RECORDINGS in .env; each viewer's Dispatcharr user decides the rest
      config.maxRecordings = j.maxRecordings || 0;   // at once: a number, 'account' (the account's stream limit) or 0 (no limit)
    }
  } catch { /* keep defaults */ }
}

// What this server offers, before and after a playlist is the one signed in with: a playlist has no recordings,
// casting or companion, and no Dispatcharr to speak of.
let offered = null;
export function applySource(cred) {
  offered ||= structuredClone(config);
  Object.assign(config, structuredClone(offered));
  if (!cred?.playlist && !cred?.p?.startsWith('m3u:')) return;
  Object.assign(config, { source: 'm3u', companion: 'none', recordings: false, thumbnails: false, cast: { ...config.cast, enabled: false } });
}

/** What this server is running as, in words: without Dispatcharr, with it, or with it and the companion. */
export function modeName() {
  if (!config.sources.dispatcharr) return 'Simple mode';
  return config.companion === 'none' ? 'Dispatcharr mode' : 'Dispatcharr + companion mode';
}
