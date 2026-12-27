// How a programme's day, length and episode read, in its details window and under the player.
export const day = (t) => new Date(t).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
export const length = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`; };

// The EPG episode tag only when it names an episode (S2E5, S2 E5, Ep. 5, xmltv_ns "1.4."), not a bare season such as "S1".
export const hasEpisode = (t) => !!t && (/(^|[^a-z])e(p(isode)?)?\.?\s*\d/i.test(t) || /^\s*\d*\s*\.\s*\d+/.test(t));

// "S7 E246" / "S07E246" / xmltv_ns "6.245." (counted from 0) -> "Season 7 Episode 246"; anything else as the EPG wrote it.
export function episodeLabel(t) {
  let m = /^\s*S(\d+)\s*E[p.]*\s*(\d+)/i.exec(t);
  if (m) return `Season ${+m[1]} Episode ${+m[2]}`;
  m = /^\s*(\d*)\s*\.\s*(\d+)/.exec(t);
  if (m) return (m[1] !== '' ? `Season ${+m[1] + 1} ` : '') + `Episode ${+m[2] + 1}`;
  m = /^\s*E(?:p(?:isode)?)?\.?\s*(\d+)/i.exec(t);
  if (m) return `Episode ${+m[1]}`;
  return t;
}
