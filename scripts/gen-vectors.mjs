#!/usr/bin/env node
/**
 * Regenerate the language-neutral test vectors in spec/vectors/*.json from the TypeScript core.
 *
 *   node scripts/gen-vectors.mjs          write the files (and delete stale ones)
 *   node scripts/gen-vectors.mjs --check  exit 1 if any file would change
 *
 * The generator (scripts/vectors/build.ts) is loaded through Vite's SSR module loader, so it
 * runs against src/core exactly as the tests do: no build step and no TypeScript runner needed.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'spec', 'vectors');
const check = process.argv.includes('--check');

const server = await createServer({
  configFile: false,
  root,
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});

let rendered;
try {
  const mod = await server.ssrLoadModule('/scripts/vectors/build.ts');
  const files = await mod.buildVectors();
  rendered = Object.entries(files).map(([name, vectors]) => ({
    file: `${name}.json`,
    count: vectors.length,
    text: mod.formatVectors(vectors),
  }));
} finally {
  await server.close();
}

const existing = new Set((await readdir(outDir).catch(() => [])).filter((f) => f.endsWith('.json')));
const changed = [];
for (const { file, text } of rendered) {
  existing.delete(file);
  const current = await readFile(path.join(outDir, file), 'utf8').catch(() => null);
  if (current !== text) changed.push(file);
}
const stale = [...existing].sort();

for (const { file, count } of rendered) {
  console.log(`${changed.includes(file) ? (check ? 'stale' : 'wrote') : 'same '}  ${file.padEnd(22)} ${count} vectors`);
}
for (const file of stale) console.log(`${check ? 'extra' : 'rm   '}  ${file}`);

if (check) {
  if (changed.length || stale.length) {
    console.error('\nspec/vectors is out of date: run `node scripts/gen-vectors.mjs`.');
    process.exit(1);
  }
} else {
  await mkdir(outDir, { recursive: true });
  for (const { file, text } of rendered) {
    if (changed.includes(file)) await writeFile(path.join(outDir, file), text);
  }
  for (const file of stale) await rm(path.join(outDir, file));
}
