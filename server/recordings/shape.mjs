// What the page needs of one recording. mine: started by this viewer here (custom_properties.started_by); series
// rules, other viewers and recordings made in Dispatcharr itself are not.
export function shape(r, user) {
  const cp = r.custom_properties || {}, prog = cp.program || {};
  const start = Date.parse(r.start_time), end = Date.parse(r.end_time), now = Date.now();
  let status = cp.status || '';
  if (!status) status = !(start > 0 && end > 0) ? 'unknown' : end <= now ? 'completed' : start <= now ? 'recording' : 'scheduled';
  if (status === 'recording' && end + 30 * 60e3 < now) status = 'interrupted';   // still "recording" long after its end: it died
  // What was really recorded (Dispatcharr's started_at / stopped_at or ended_at, UTC without a zone), and its size: a stopped
  // or interrupted recording is shorter than its scheduled times.
  const utc = (v) => (v ? Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : v.replace(' ', 'T') + 'Z') : NaN);
  const from = utc(cp.started_at), to = utc(cp.stopped_at || cp.ended_at);
  const actual = from > 0 && to > from ? { from, to, bytes: +cp.bytes_written || 0 } : null;
  return { id: r.id, channelId: String(r.channel), title: prog.title || cp.file_name || 'Recording', description: prog.description || cp.description || '',
    start, end, status, actual, mine: !!user && cp.started_by === user.u, startedBy: cp.started_by || null, file: !!cp.file_path && ['completed', 'stopped', 'interrupted'].includes(status) };
}

