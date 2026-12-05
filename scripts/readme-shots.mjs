#!/usr/bin/env node
/**
 * Draw the sugarpill pictures with scripts/readme-hero.mjs:
 *
 *   assets/logo.svg               the logo: one capsule on a white disc
 *   assets/readme/hero.png        top of the README and of the landing page, dark ink for light pages
 *   assets/readme/hero-dark.png   the same in light ink, for dark pages
 *
 * `npm run readme:shots` runs this script.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { heroSvg, logoSvg } from './readme-hero.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'assets', 'readme');
mkdirSync(out, { recursive: true });

writeFileSync(path.join(root, 'assets', 'logo.svg'), logoSvg() + '\n');
console.log('assets/logo.svg');

const font = (weight) =>
  `@font-face{font-family:'IBM Plex Mono';font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(
    path.join(root, 'node_modules', '@fontsource', 'ibm-plex-mono', 'files', `ibm-plex-mono-latin-${weight}-normal.woff2`),
  ).toString('base64')})}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 820, height: 900 }, deviceScaleFactor: 2 });
  for (const [name, dark] of [
    ['hero', false],
    ['hero-dark', true],
  ]) {
    await page.setContent(`<style>${font(400)}${font(500)}body{margin:0;background:transparent}</style>${heroSvg({ dark })}`);
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(out, `${name}.png`);
    await page.locator('svg').screenshot({ path: file, omitBackground: true });
    console.log(path.relative(root, file));
  }
} finally {
  await browser.close();
}
