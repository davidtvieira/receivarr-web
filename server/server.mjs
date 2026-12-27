import http from 'node:http';
import { COMPANION, DEINTERLACE_SERVER, DISPATCHARR, PLAYLISTS, XTREAM, PORT } from './config.mjs';
import { handler } from './app.mjs';

http.createServer(handler).listen(PORT, () => {
  console.log(`receivarr-web on :${PORT}, ${[XTREAM && 'Dispatcharr ' + DISPATCHARR.origin, PLAYLISTS && 'M3U playlists'].filter(Boolean).join(' and ')}, companion ${COMPANION?.origin || 'none'}, server deinterlacing ${DEINTERLACE_SERVER ? 'on' : 'off'}`);
});
