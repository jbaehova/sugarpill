import { defineConfig, devices } from '@playwright/test';

// End-to-end tests open built envelopes straight from disk (file://), like a real user,
// and drive the built CLI. Run `npm run build` first (`npm run e2e` does).
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { ...devices['Desktop Chrome'], acceptDownloads: true, trace: 'retain-on-failure' },
});
