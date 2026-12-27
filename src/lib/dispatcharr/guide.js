// The programme guide: the whole of /xmltv.php in one request, matched to channels by guide id.
import { AuthError, credQuery } from './session.js';
import { statusError } from '../errorText.js';

// XMLTV time: "20261127094500 +0000" -> ms
function xmltvTime(t) {
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\s*(?:([+-])(\d\d)(\d\d))?/.exec(t || '');
  if (!m) return NaN;
  const off = m[7] ? (m[7] === '-' ? -1 : 1) * (+m[8] * 60 + +m[9]) * 60000 : 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - off;
}

// The whole guide in one request (/xmltv.php), matched to channels by their guide id.
// Returns Map(stream id -> programmes sorted by start). Catch-up availability is taken from the channel (tv_archive).
export async function fetchGuide(cred, channels) {
  const r = await fetch(`/xmltv.php?${credQuery(cred)}`);
  if (r.status === 401 || r.status === 403) throw new AuthError('Signed out');
  if (!r.ok) throw statusError(`xmltv → ${r.status}`, r.status);
  const doc = new DOMParser().parseFromString(await r.text(), 'text/xml');
  const byEpg = new Map();
  for (const c of channels) if (c.epgId) { if (!byEpg.has(c.epgId)) byEpg.set(c.epgId, []); byEpg.get(c.epgId).push(c); }
  const out = new Map(), cutoff = Date.now() - 24 * 3600e3;   // keep up to a day back (catch-up archives are about that deep)
  for (const el of doc.getElementsByTagName('programme')) {
    const targets = byEpg.get(el.getAttribute('channel'));
    if (!targets) continue;
    const s = xmltvTime(el.getAttribute('start')), e = xmltvTime(el.getAttribute('stop'));
    if (!(e > cutoff) || !(e > s)) continue;
    const title = el.getElementsByTagName('title')[0]?.textContent || '', description = el.getElementsByTagName('desc')[0]?.textContent || '';
    const categories = [...new Set([...el.getElementsByTagName('category')].map((x) => (x.textContent || '').trim()).filter(Boolean))];
    const episode = (el.getElementsByTagName('episode-num')[0]?.textContent || '').trim();
    const image = el.getElementsByTagName('icon')[0]?.getAttribute('src')?.trim().replace(/^https?:\/\/[^/]+(?=\/api\/)/, '') || '';   // the programme's picture, when the EPG has one (Dispatcharr's own through this origin, like the logos)
    for (const c of targets) {
      if (!out.has(c.id)) out.set(c.id, []);
      out.get(c.id).push({ s, e, title, description, categories, episode, image, archive: c.archiveDays > 0 });
    }
  }
  // Some guides list two programmes at one time (two sources for one channel): the longer one stays.
  for (const [id, list] of out) {
    list.sort((a, b) => a.s - b.s || b.e - a.e);
    out.set(id, list.filter((p, i) => !i || p.s !== list[i - 1].s));
  }
  return out;
}
