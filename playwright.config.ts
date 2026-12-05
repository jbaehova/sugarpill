import { defineConfig, devices } from '@playwright/test';

// End-to-end tests open built envelopes straight from disk (file://), like a real user.
// Run `npm run build` first (npm run e2e does).
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  use: { ...devices['Desktop Chrome'], acceptDownloads: true },
});
