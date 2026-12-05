#!/usr/bin/env node
/**
 * Build the website (GitHub Pages) into _site/:
 *
 *   index.html + assets/       the landing page (site/): plain HTML and CSS, bundled with Vite
 *   sugarpill-envelope.html    the blank envelope, which the landing page links to
 *
 * Run `npm run build` first; `npm run site` runs this script.
 */
import { copyFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envelope = path.join(root, 'dist', 'envelope.html');
const out = path.join(root, '_site');

if (!existsSync(envelope)) {
  console.error('dist/envelope.html is missing: run `npm run build` first.');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
await build({ configFile: path.join(root, 'vite.site.config.ts'), logLevel: 'warn' });
copyFileSync(envelope, path.join(out, 'sugarpill-envelope.html'));
console.log(`site  ${path.relative(root, out)}/ (landing page, blank envelope)`);
