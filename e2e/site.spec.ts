import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, sep } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ROOT } from './helpers';

// The website (npm run site → _site/). By default it is served from disk on a local port.
// SITE_URL=https://…/ runs the same checks against the deployed site.
const SITE_DIR = join(ROOT, '_site');
let base = process.env.SITE_URL ?? '';
let server: Server | undefined;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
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
async function visitor(browser: import('@playwright/test').Browser) {
  const problems: string[] = [];
  const origin = new URL(base).origin;
  const context: BrowserContext = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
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

test('the landing page is one plain page that opens a blank envelope', async ({ browser, request }) => {
  const { context, page, problems } = await visitor(browser);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Every new drug has to beat a placebo. Your AI never had to.',
  );
  const picture = page.locator('img.picture');
  await expect(picture).toBeVisible();
  expect(await picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.getByTestId('ballot')).toContainText(/SP2\.[0-9a-f]{6}\./);
  // The page runs no script of its own.
  expect(await page.locator('script').count()).toBe(0);

  // The site is this page and the blank envelope: no sample trial is published.
  if (!process.env.SITE_URL) {
    for (const gone of ['acme-trial.html', 'samples/ballots.txt']) {
      expect((await request.get(new URL(gone, base).href)).status(), gone).toBe(404);
    }
  }

  // The page names the blank envelope's code hash, which is published next to it.
  const code = (await (await request.get(new URL('sugarpill-envelope.code.txt', base).href)).text()).trim();
  expect(code).toMatch(/^[0-9a-f]{64}$/);
  await expect(page.getByTestId('envelope-code')).toHaveText(`#${code.slice(0, 8)}`);

  // The blank envelope opens on the create screen and shows the same code.
  await page.getByTestId('open-blank').click();
  await expect(page).toHaveURL(/sugarpill-envelope\.html#create$/);
  await expect(page.getByTestId('screen-create')).toBeVisible();
  expect(await page.getByTestId('code-hash').getAttribute('data-hash')).toBe(code);

  await context.close();
  expect(problems, 'no requests outside the site, no HTTP errors, no console or page errors').toEqual([]);
});

test('the landing page fits a phone without scrolling sideways', async ({ browser }) => {
  const { context, page, problems } = await visitor(browser);
  await page.setViewportSize({ width: 375, height: 720 });
  await expect(page.getByTestId('open-blank')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await context.close();
  expect(problems).toEqual([]);
});
