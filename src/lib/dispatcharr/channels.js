// Channel list rows from the Xtream API -> the shape the app uses.

// Logos come as absolute URLs; route Dispatcharr's own through this origin (avoids mixed content), and take none from other sites.
function iconUrl(u) {
  if (!u) return '';
  try { const x = new URL(u, location.href); return x.pathname.startsWith('/api/') ? x.pathname + x.search : x.origin === location.origin ? x.href : ''; } catch { return ''; }
}

export function mapChannels(rows, cats) {
  const groups = Object.fromEntries(cats.map((g) => [String(g.category_id), g.category_name]));
  const channels = rows
    .map((r) => ({ id: String(r.stream_id), name: r.name, num: +r.num || 0, archiveDays: +r.tv_archive === 1 ? +r.tv_archive_duration || 0 : 0, gid: String(r.category_id ?? ''), icon: iconUrl(r.stream_icon), epgId: r.epg_channel_id ? String(r.epg_channel_id) : '' }))
    .sort((a, b) => a.num - b.num);
  return { channels, groups };
}
