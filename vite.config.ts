import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/**
 * Puts the logo into the page as its icon. The envelope is one file that copies itself, so the icon
 * cannot be a second file next to it: the link in envelope.html is replaced by the picture itself.
 */
const iconInPage = (): Plugin => ({
  name: 'sugarpill-icon-in-page',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => {
      const icon = 'data:image/svg+xml,' + encodeURIComponent(readFileSync(here('./assets/logo.svg'), 'utf8').trim());
      const out = html.replace('href="../../assets/logo.svg"', `href="${icon}"`);
      if (out === html) throw new Error('envelope.html has no link to assets/logo.svg to replace');
      return out;
    },
  },
});

// Builds the envelope: one self-contained HTML file (dist/envelope.html).
export default defineConfig({
  root: here('./src/envelope'),
  plugins: [iconInPage(), react(), viteSingleFile()],
  build: {
    outDir: here('./dist'),
    emptyOutDir: false,
    rolldownOptions: { input: here('./src/envelope/envelope.html') },
  },
  server: { open: '/envelope.html?demo' },
});
