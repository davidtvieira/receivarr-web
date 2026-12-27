// Browser tests: the built app, the real web server and a fake Dispatcharr (e2e/server.mjs). `npm run build && npm run test:e2e`.
import { defineConfig, devices } from '@playwright/test';

const port = process.env.E2E_PORT || '4173';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, locale: 'en-GB', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], colorScheme: 'light' } }],
  webServer: { command: 'node e2e/server.mjs', url: `http://127.0.0.1:${port}/config.json`, reuseExistingServer: false },
});
