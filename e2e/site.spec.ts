import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, sep } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ROOT, voteThrough } from './helpers';

// The demo site (npm run site → _site/). By default it is served from disk on a local port.
// SITE_URL=https://…/ runs the same checks against the deployed site.
const SITE_DIR = join(ROOT, '_site');
let base = process.env.SITE_URL ?? '';
let server: Server | undefined;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

test.beforeAll(async () => {
  if (base) return;
  if (!existsSync(join(SITE_DIR, 'index.html'))) throw new Error('_site is missing: run `npm run site`');
  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    let file = normalize(join(SITE_DIR, decodeURIComponent(url.pathname)));
    if (!file.startsWith(SITE_DIR + sep) && file !== SITE_DIR) return void res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

test.afterAll(() => {
  server?.close();
});

/**
 * A fresh visitor: own storage, and every page it opens (including new tabs) must make
 * no request outside the site and log no console or page errors.
 */
async function visitor(browser: import('@playwright/test').Browser, locale: string) {
  const problems: string[] = [];
  const origin = new URL(base).origin;
  const context: BrowserContext = await browser.newContext({ locale, viewport: { width: 1280, height: 900 } });
  context.on('request', (r) => {
    const url = r.url();
    if (/^(data|blob|about):/.test(url)) return;
    if (new URL(url).origin !== origin) problems.push(`request outside the site: ${url}`);
  });
  context.on('response', (r) => {
    if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  const watch = (page: Page) => {
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
    });
  };
  context.on('page', watch);
  const page = await context.newPage();
  await page.goto(base);
  return { context, page, problems };
}

test('a visitor votes in the Korean trial, then counts it with the sample chat log', async ({ browser }) => {
  const { context, page, problems } = await visitor(browser, 'ko-KR');
  await expect(page.getByTestId('hero-title')).toHaveText('회사 AI, 설탕 알약보다 나을까요?');
  await expect(page.getByTestId('scenario')).toContainText('Acme 사내 어시스턴트');

  // 1. Vote: the sealed trial opens in a new tab, in Korean.
  const [trialPage] = await Promise.all([context.waitForEvent('page'), page.getByTestId('open-trial').click()]);
  await expect(trialPage).toHaveURL(/acme-trial\.ko\.html$/);
  await expect(trialPage.getByTestId('trial-title')).toHaveText('Acme 사내 어시스턴트 vs 설탕 알약');
  let k = 0;
  const actions = ['pick-1', 'pick-2', 'pick-same', 'pick-1', 'pick-neither'] as const;
  const ballot = await voteThrough(trialPage, 10, () => actions[k++ % actions.length]!, undefined, (s) =>
    s.position === 0 ? 'guess-1' : s.position === 1 ? 'guess-2' : 'guess-unsure',
  );
  const code = ballot.match(/SP2\.[0-9a-f]{6}\.[a-z2-7]{4}\.[abtn]{10}\.[abu-]{10}\.[0-9a-z]{2}/)?.[0];
  expect(code, `ballot has an SP2 code:\n${ballot}`).toBeTruthy();
  await expect(trialPage.getByTestId('reveal-list')).toBeVisible();

  // 2. Count: one click pastes the sample chat log (plus this visitor's ballot) into the count screen.
  await page.getByTestId('chat-log-toggle').click();
  await expect(page.getByTestId('chat-log')).toContainText('SP2.');
  const [tallyPage] = await Promise.all([context.waitForEvent('page'), page.getByTestId('open-tally').click()]);
  await expect(tallyPage).toHaveURL(/acme-trial\.ko\.html#tally$/);
  const input = tallyPage.getByTestId('tally-input');
  await expect(input).toHaveValue(/한지수/);
  await expect(input).toHaveValue(new RegExp(code!.replace(/\./g, '\\.')));
  await tallyPage.getByTestId('tally-count').click();
  const results = tallyPage.getByTestId('tally-results');
  await expect(results).toBeVisible();
  await expect(tallyPage.getByTestId('tally-error')).toHaveCount(0);
  await expect(tallyPage.getByTestId('stat-ballots').locator('.stat-value')).toHaveText('9');
  await expect(tallyPage.getByTestId('blinding')).toBeVisible();
  await expect(tallyPage.getByTestId('tells')).toBeVisible();
  await expect(tallyPage.getByTestId('cost-per-usable')).toBeVisible();

  await context.close();
  expect(problems, 'no requests outside the site, no HTTP errors, no console or page errors').toEqual([]);
});

test('the English landing, its files, and the language switch', async ({ browser }) => {
  const { context, page, problems } = await visitor(browser, 'en-US');
  await expect(page.getByTestId('hero-title')).toHaveText('Does your company AI beat a sugar pill?');
  await expect(page.getByTestId('scenario')).toContainText('$0.12');

  // Counting without voting first: just the 8 sample ballots.
  const [tallyPage] = await Promise.all([context.waitForEvent('page'), page.getByTestId('hero-tally').click()]);
  await expect(tallyPage).toHaveURL(/acme-trial\.en\.html#tally$/);
  await tallyPage.getByTestId('tally-count').click();
  await expect(tallyPage.getByTestId('stat-ballots').locator('.stat-value')).toHaveText('8');
  await expect(tallyPage.getByTestId('tally-results')).toHaveAttribute('data-verdict', /^(cant-tell|treatment|placebo)$/);
  await tallyPage.close();

  // Downloads are real files: two sealed trials, the blank envelope and the chat log.
  for (const id of ['download-trial', 'download-blank']) {
    const href = await page.getByTestId(id).getAttribute('href');
    const res = await page.request.get(new URL(href!, base).href);
    expect(res.ok(), href!).toBe(true);
    expect(await res.text()).toContain('id="sugarpill-trial"');
  }
  const log = await page.request.get(new URL('samples/ballots.en.txt', base).href);
  expect(await log.text()).toMatch(/SP2\./);

  // The blank envelope opens on the create screen.
  const [blank] = await Promise.all([context.waitForEvent('page'), page.getByTestId('open-blank').click()]);
  await expect(blank.getByTestId('screen-create')).toBeVisible();
  await blank.close();

  // Switching language switches the trial the page points at, and the envelope follows.
  await page.getByRole('button', { name: 'Switch language to Korean' }).click();
  await expect(page.getByTestId('hero-title')).toHaveText('회사 AI, 설탕 알약보다 나을까요?');
  await expect(page.getByTestId('open-trial')).toHaveAttribute('href', 'acme-trial.ko.html');
  const [ko] = await Promise.all([context.waitForEvent('page'), page.getByTestId('open-trial').click()]);
  await expect(ko.getByTestId('start-vote')).toHaveText('시작');

  await context.close();
  expect(problems, 'no requests outside the site, no HTTP errors, no console or page errors').toEqual([]);
});
