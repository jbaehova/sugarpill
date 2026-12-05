#!/usr/bin/env node
/**
 * Regenerate the language-neutral test vectors in spec/vectors/*.json from the TypeScript core.
 *
 *   node scripts/gen-vectors.mjs          write the files that changed (and delete stale ones)
 *   node scripts/gen-vectors.mjs --check  exit 1 if any file would change
 *
 * A file "changes" only beyond spec/README.md's number tolerance, so the result is the same on
 * every platform.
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

// Floating-point results can differ in the last bits between platforms: macOS on arm64 and Linux
// on x64 disagree on a few interval ends. So a file counts as unchanged when it matches under the
// comparison rule in spec/README.md: numbers within 1e-9 relative, except in the files that hold
// 32-bit words, which compare exactly. Key order and everything else must still match.
const EXACT_FILES = new Set(['util.json', 'ballot-encode.json']);

function sameValue(a, b, exact) {
  if (typeof a === 'number' && typeof b === 'number') {
    return exact ? Object.is(a, b) : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameValue(x, b[i], exact));
  }
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && sameValue(a[k], b[k], exact));
  }
  return a === b;
}

function sameFile(file, current, text) {
  if (current === text) return true;
  if (current === null) return false;
  try {
    return sameValue(JSON.parse(current), JSON.parse(text), EXACT_FILES.has(file));
  } catch {
    return false;
  }
}

const existing = new Set((await readdir(outDir).catch(() => [])).filter((f) => f.endsWith('.json')));
const changed = [];
for (const { file, text } of rendered) {
  existing.delete(file);
  const current = await readFile(path.join(outDir, file), 'utf8').catch(() => null);
  if (!sameFile(file, current, text)) changed.push(file);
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
