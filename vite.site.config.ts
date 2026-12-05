import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Builds the landing page (plain HTML and CSS) into _site/. Run it through scripts/build-site.mjs
// (`npm run site`), which also puts the blank envelope next to it.
export default defineConfig({
  root: here('./site'),
  base: './',
  build: {
    outDir: here('./_site'),
    emptyOutDir: false,
  },
});
