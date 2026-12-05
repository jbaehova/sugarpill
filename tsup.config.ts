import { defineConfig } from 'tsup';

// Builds the CLI (dist/cli.js) and the library entry (dist/index.js).
// dist/cli.js reads the envelope template from dist/envelope.html (built by vite).
export default defineConfig({
  entry: { cli: 'src/cli/index.ts', index: 'src/index.ts' },
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  // Type declarations come from `npm run build:types` (tsc6), since tsup's dts step
  // needs the TypeScript 6 compiler API that TypeScript 7 no longer ships.
  dts: false,
  clean: false,
  sourcemap: false,
});
