import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Builds the demo site's landing page into _site/. Run it through scripts/build-site.mjs
// (`npm run site`), which seals the demo trials first and passes what it made as __DEMO__.
export default defineConfig({
  root: here('./site'),
  base: './',
  plugins: [react()],
  build: {
    outDir: here('./_site'),
    emptyOutDir: false,
    chunkSizeWarningLimit: 4096,
  },
});
