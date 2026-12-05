import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts, whose root is the envelope app.
export default defineConfig({
  test: {
    root: '.',
    include: ['test/**/*.test.{ts,tsx}'],
    environment: 'node',
    testTimeout: 30_000,
  },
});
