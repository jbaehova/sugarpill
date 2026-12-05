#!/usr/bin/env node
/**
 * Build the website (GitHub Pages) into _site/:
 *
 *   index.html + assets/          the landing page (site/): plain HTML and CSS, bundled with Vite
 *   sugarpill-envelope.html       the blank envelope, which the landing page links to
 *   sugarpill-envelope.code.txt   the envelope's code hash, for `sugarpill verify --expect` and
 *                                 for comparing with "Code #…" at the bottom of any envelope
 *
 * Run `npm run build` first; `npm run site` runs this script.
 */
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envelope = path.join(root, 'dist', 'envelope.html');
const codeFile = path.join(root, 'dist', 'envelope.code.txt');
const out = path.join(root, '_site');

if (!existsSync(envelope) || !existsSync(codeFile)) {
  console.error('dist/envelope.html or dist/envelope.code.txt is missing: run `npm run build` first.');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
await build({ configFile: path.join(root, 'vite.site.config.ts'), logLevel: 'warn' });
copyFileSync(envelope, path.join(out, 'sugarpill-envelope.html'));
const code = readFileSync(codeFile, 'utf8').trim();
if (!/^[0-9a-f]{64}$/.test(code)) throw new Error(`dist/envelope.code.txt does not hold a code hash: ${code}`);
writeFileSync(path.join(out, 'sugarpill-envelope.code.txt'), `${code}\n`);

// The landing page names the blank envelope's code, so anyone can compare it with "Code #…" in a file.
const index = path.join(out, 'index.html');
const page = readFileSync(index, 'utf8');
if (!page.includes('__ENVELOPE_CODE__')) throw new Error('site/index.html has no __ENVELOPE_CODE__ placeholder');
writeFileSync(index, page.replaceAll('__ENVELOPE_CODE__', code.slice(0, 8)));
console.log(`site  ${path.relative(root, out)}/ (landing page, blank envelope, code #${code.slice(0, 8)})`);
