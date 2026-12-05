import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Builds the envelope: one self-contained HTML file (dist/envelope.html).
export default defineConfig({
  root: 'src/envelope',
  plugins: [preact(), viteSingleFile()],
  build: {
    outDir: '../../dist',
    emptyOutDir: false,
    rollupOptions: { input: 'src/envelope/envelope.html' },
  },
});
