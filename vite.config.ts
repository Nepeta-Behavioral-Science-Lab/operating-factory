/// <reference types="vitest/config" />
import { configDefaults } from 'vitest/config';
import { defineConfig } from 'vite';

// During development the competition API runs in `wrangler dev` on port 8787.
export default defineConfig({
  server: {
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', ws: true },
    },
  },
  // e2e/*.spec.ts are browser tests for Playwright (npm run e2e), not unit tests.
  test: {
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
});
