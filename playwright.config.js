import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:5178', browserName: 'chromium', actionTimeout: 10000, trace: 'retain-on-failure' },
  webServer: [
    { command: 'node server/browser-server.mjs', url: 'http://127.0.0.1:3009/api/health', reuseExistingServer: false },
    {
      command: 'npm --prefix client run dev -- --host 127.0.0.1 --port 5178 --strictPort',
      url: 'http://127.0.0.1:5178',
      env: { PUBQUIZ_API_TARGET: 'http://127.0.0.1:3009' },
      reuseExistingServer: false,
    },
  ],
});
