import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Builds the envelope: one self-contained HTML file (dist/envelope.html).
export default defineConfig({
  root: here('./src/envelope'),
  plugins: [preact(), viteSingleFile()],
  build: {
    outDir: here('./dist'),
    emptyOutDir: false,
    rolldownOptions: { input: here('./src/envelope/envelope.html') },
  },
  server: { open: '/envelope.html?demo' },
});
