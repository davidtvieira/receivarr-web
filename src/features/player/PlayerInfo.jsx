import Button from '../../components/ui/Button.jsx';
import { History, Star, StarFilled } from '../../components/ui/Icons.jsx';
import { config } from '../../lib/config.js';
import { isDebug } from './hooks/useDebugStats.js';
import { sourceParts } from './hooks/useStreamInfo.js';

// Over the top of the video, one line: the channel, then a LIVE marker (NOT LIVE after a pause or going back, REPLAY for a past
// programme) with Dispatcharr's details of the source (viewers with a Dispatcharr web login; in debug mode, DEBUG in .env,
// the browser's own line when Dispatcharr has none), and the favourite star.
const VIDEO = [[/^avc|^h264/i, 'H.264'], [/^hvc|^hev|^h265/i, 'H.265'], [/^mp4v|^mpeg2|^m2v/i, 'MPEG-2'], [/^av01/i, 'AV1']];
const AUDIO = [[/^mp4a/i, 'AAC'], [/^ac-3|^ac3/i, 'AC-3'], [/^ec-3|^eac3/i, 'E-AC-3'], [/^mp3|^\.mp3/i, 'MP3'], [/^mp2|^mpeg/i, 'MP2']];
const name = (list, c) => (c ? (list.find(([re]) => re.test(c)) || [0, c.split('.')[0].toUpperCase()])[1] : '');
const CHANNELS = { 1: 'mono', 2: 'stereo', 6: '5.1', 8: '7.1' };

// "1080p · 50 fps · H.264 · AAC stereo · 2.9 Mbps", from what the player actually decoded.
export function streamLine(m) {
  if (!m) return '';
  const parts = [];
  if (m.height) parts.push(m.height + 'p');
  if (m.fps) parts.push(Math.round(m.fps) + ' fps');
  if (m.videoCodec) parts.push(name(VIDEO, m.videoCodec));
  if (m.audioCodec) parts.push([name(AUDIO, m.audioCodec), CHANNELS[m.audioChannelCount]].filter(Boolean).join(' '));
  if (m.kbps) parts.push(m.kbps >= 1000 ? (m.kbps / 1000).toFixed(1) + ' Mbps' : m.kbps + ' kbps');
  return parts.join(' · ');
}

// rewoundAt: the moment being watched after going back on a live channel, else null. The info then stays as it is live
// (the programme on at that moment), tagged; `replay` alone is a past programme opened from the guide.
export default function PlayerInfo({ num, info, source, channel, replay, rewoundAt, isFav, onToggleFav, onLiveEdge }) {
  const rewound = rewoundAt != null;
  const past = !!replay && !replay.rewound;
  const catchDays = config.catchup && channel.archiveDays > 0 ? channel.archiveDays : 0;
  const source_ = sourceParts(source).join(' · ');
  const tech = source_ || (isDebug() ? streamLine(info) : '');
  return (
    <div className="pinfo">
      <div className="pinfo__text">
        <h1 className="pinfo__title">{channel.name}</h1>
        {catchDays > 0 && <span className="pinfo__catchup" role="img" aria-label="Replay available" title={`Catch-up: ${catchDays} day${catchDays > 1 ? 's' : ''} back`}><History size={16} /></span>}
        <div className="pinfo__meta">
          {num != null && <span className='pinfo__num' aria-hidden='true'>{num}</span>}
          {past || rewound ? <span className="pinfo__tag is-replay">{past ? 'Replay' : 'Not live'}</span>
            : <button type="button" className="pinfo__tag" onClick={onLiveEdge} title="Jump to the newest moment">Live</button>}
          {tech && <span className="pinfo__tech" title={source_ ? (source.live ? 'The source playing now' : 'The source started last') : undefined}>{tech}</span>}
        </div>
      </div>
      <div className="pinfo__actions">
        <Button variant="icon" onClick={onToggleFav} aria-pressed={isFav} aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
          title={isFav ? 'Remove from favourites (S)' : 'Add to favourites (S)'} icon={isFav ? <StarFilled /> : <Star />} />
      </div>
    </div>
  );
}
