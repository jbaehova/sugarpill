#!/usr/bin/env node
/**
 * Draw the sugarpill pictures with scripts/readme-hero.mjs:
 *
 *   assets/logo.svg               the logo: one capsule on a white disc
 *   assets/readme/hero.png        top of the README and of the landing page, dark ink for light pages
 *   assets/readme/hero-dark.png   the same in light ink, for dark pages
 *   assets/readme/facts.png       the "Trial Facts" label in the README
 *   assets/readme/result.png      the example verdict in the README (the numbers of its example report)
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

  // The two cards use the envelope's own fonts: Open Sans from Cloudscape, IBM Plex Mono for numbers.
  const openSans = readFileSync(path.join(root, 'node_modules', '@cloudscape-design', 'global-styles', 'fonts.css'), 'utf8');
  const cardStyle = `${openSans}${font(400)}${font(500)}
    *{box-sizing:border-box}body{margin:0;background:#fff;color:#111;font-family:'Open Sans',sans-serif}
    .mono{font-family:'IBM Plex Mono',monospace}`;
  for (const [name, html] of [
    ['facts', factsCard()],
    ['result', resultCard()],
  ]) {
    await page.setViewportSize({ width: 820, height: 900 });
    await page.setContent(`<style>${cardStyle}</style>${html}`);
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(out, `${name}.png`);
    await page.locator('.card').screenshot({ path: file });
    console.log(path.relative(root, file));
  }
} finally {
  await browser.close();
}

/** The "Trial Facts" label, styled like a drug facts panel. */
function factsCard() {
  const row = (label, text, thick = false) =>
    `<div style="padding:9px 0;border-bottom:${thick ? 5 : 1.5}px solid #111"><b style="font-weight:800">${label}</b>&nbsp; ${text}</div>`;
  return `<div class="card" style="width:560px;padding:12px 18px 14px;border:3px solid #111;font-size:15.5px;line-height:1.55">
    <div style="font-size:38px;font-weight:800;line-height:1.2;padding-bottom:6px;border-bottom:8px solid #111">Trial Facts</div>
    ${row('Uses', 'Finds out whether the AI you deployed beats a cheap plain model on your own real questions.')}
    ${row('Directions', 'Collect 10 to 30 real questions and two answers to each. Seal them into one HTML file. Send it to the people who do the work. Count what comes back.', true)}
    ${row('Active ingredients', 'A blind side-by-side vote. A check of whether the blind held. A conservative 95% range. Cost per usable answer.')}
    ${row('Inactive ingredients', 'No server. No account. No install. Nothing uploaded.', true)}
    ${row('Warnings', 'Preference is not correctness. Ten questions tell you about those ten.')}
    <div style="padding:9px 0 0"><b style="font-weight:800">Side effects</b>&nbsp; May include budget reviews.</div>
  </div>`;
}

/** The example verdict: the numbers of the example report in the README (8 voters on examples/). */
function resultCard() {
  const r = { low: 0.39, high: 0.82, rate: 0.62, decisive: [36, 22], need: 0.71, guessed: 0.59 };
  const x = (p) => `${p * 100}%`;
  const col = (head, value, sub, last = false) =>
    `<div style="flex:1;padding:0 16px;${last ? '' : 'border-right:1.5px solid #c8c8cf;'}">
      <div style="font-size:15px;font-weight:700">${head}</div>
      <div class="mono" style="font-size:34px;font-weight:500;line-height:1.35">${value}</div>
      <div style="font-size:13.5px;color:#33373d;line-height:1.45">${sub}</div></div>`;
  return `<div class="card" style="width:600px;padding:10px 10px 12px">
    <div style="font-size:30px;font-weight:800;line-height:1.25">Can’t tell yet.</div>
    <div style="font-size:15.5px;color:#33373d;line-height:1.6;margin-top:6px">Acme Assistant costs 150× more per answer. With 58 decisive votes, one side needs at least 71% of them for a verdict. Acme Assistant got 62%.</div>
    <div style="position:relative;height:108px;margin:18px 0 10px">
      <div class="mono" style="position:absolute;left:${x(0.5)};top:0;transform:translateX(-50%);font-size:12.5px;color:#33373d">50% = no difference</div>
      <div style="position:absolute;left:0;right:0;top:34px;height:12px;border-radius:6px;background:#efeff1"></div>
      <div style="position:absolute;left:${x(r.low)};width:${x(r.high - r.low)};top:34px;height:12px;border-radius:6px;background:#c8c8d3"></div>
      <div style="position:absolute;left:${x(r.need)};width:${x(1 - r.need)};top:31px;height:18px;border-top:1.5px dashed #33373d;border-bottom:1.5px dashed #33373d;border-right:1.5px dashed #33373d;border-radius:0 6px 6px 0"></div>
      <div style="position:absolute;left:${x(0.5)};top:22px;height:34px;border-left:1.5px dashed #111"></div>
      <div style="position:absolute;left:${x(r.rate)};top:26px;width:4px;margin-left:-2px;height:28px;background:#111"></div>
      <div class="mono" style="position:absolute;left:${x(r.low)};top:62px;transform:translateX(-50%);font-size:12.5px">39%</div>
      <div class="mono" style="position:absolute;left:${x(r.rate)};top:84px;transform:translateX(-50%);font-size:12.5px;font-weight:500">62% picked Acme Assistant</div>
      <div class="mono" style="position:absolute;left:${x(r.high)};top:62px;transform:translateX(-50%);font-size:12.5px">82%</div>
      <div class="mono" style="position:absolute;right:0;top:0;font-size:11.5px;color:#33373d">dashed: 71%+ needed</div>
    </div>
    <div style="display:flex;margin:0 -16px">
      ${col('Price per answer', '150×', '$0.12 vs $0.0008')}
      ${col('Decisive votes', `${r.decisive[0]}:${r.decisive[1]}`, 'Acme Assistant to sugar pill')}
      ${col('Blinding check', 'Unclear', 'Voters guessed right 59% of the time. Too few guesses yet to show the blind held.', true)}
    </div>
  </div>`;
}
