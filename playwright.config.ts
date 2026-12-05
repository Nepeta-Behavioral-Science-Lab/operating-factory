// Browser tests (npm run e2e). The game is built and served by `vite preview`; the tests drive it
// through its own controls. Game time is advanced with Playwright's fake clock, so a two-hour
// playthrough takes minutes.

import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.ts',
  timeout: 60 * 60 * 1000,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1600, height: 1000 },
    trace: 'off',
  },
  webServer: {
    command: 'npx vite build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180 * 1000,
  },
});
