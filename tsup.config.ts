import { defineConfig } from 'tsup';

// Builds the CLI (dist/cli.js) and the library entry (dist/index.js).
export default defineConfig({
  entry: { cli: 'src/cli/index.ts', index: 'src/index.ts' },
  format: ['esm'],
  target: 'node20',
  dts: { entry: { index: 'src/index.ts' } },
  clean: false,
  sourcemap: false,
  banner: ({ format }) => (format === 'esm' ? {} : {}),
});
