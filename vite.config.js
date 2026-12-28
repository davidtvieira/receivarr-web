import { readFileSync } from 'fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server forwards the server's paths to this app's own server (npm start, with DISPATCHARR_URL set).
const target = process.env.SERVER_URL || 'http://127.0.0.1:8080';
const paths = ['/api', '/proxy', '/output', '/player_api.php', '/live', '/timeshift', '/streaming', '/xmltv.php', '/config.json', '/about.json', '/ip.json', '/debug.json', '/session', '/seal', '/m3u', '/profile', '/stream-info', '/stream-close', '/thumbnail', '/refresh', '/rec/', '/recordings', '/tc/'];
export default defineConfig({
  plugins: [react()],
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version), __BUILD__: JSON.stringify(new Date().toISOString().slice(5, 16).replace('T', ' ')) },
  server: { host: true, port: 5173, proxy: Object.fromEntries(paths.map((p) => [p, target])) },
});
