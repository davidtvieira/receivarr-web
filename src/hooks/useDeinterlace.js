import { useState } from 'react';
import { config } from '../lib/config.js';
import { notify } from '../lib/notify.js';

// Deinterlacing, chosen by each viewer in the player, for this visit only (every page load starts off):
//   '' off (the default) | 'browser' (GPU shader on this device) | 'server' (the server's GPU, DEINTERLACE_SERVER=true)
// deint: play through the server's ffmpeg (/tc/); vdeint: run the shader on this device. Server is offered only when the
// server has it on; a 'server' choice left over from a server without it counts as off.
const NAMES = { '': 'off', browser: 'on this device', server: 'on the server' };

export function useDeinterlace() {
  const server = !!config.serverDeint;
  const [mode, setModeState] = useState('');   // always off when the app opens: not remembered, so no player starts through the converter by itself
  const setMode = (m) => { setModeState(m); notify('Deinterlace ' + NAMES[m]); };
  // vdeint: the on-device shader runs in the main player; server mode's extra Multiview tiles use it too (MultiView.jsx).
  return { mode, setMode, server, deint: mode === 'server', vdeint: mode === 'browser' };
}
