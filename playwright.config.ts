import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  use: {
    baseURL: 'http://localhost:5173',
    browserName: 'chromium',
    ...(process.env.TEST_CHROMIUM_PATH ? {launchOptions:{executablePath:process.env.TEST_CHROMIUM_PATH}} : {}),
  },
  webServer: [
    { command: 'node --import tsx tests/browser-fixture.ts', url: 'http://localhost:8787/api/nba/meta', reuseExistingServer: false, timeout: 60_000 },
    { command: 'npm run dev -- --host 127.0.0.1 --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: false, timeout: 60_000 },
  ],
})
