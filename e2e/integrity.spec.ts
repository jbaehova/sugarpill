import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { envelopeCodeHash, injectTrial, isBuiltEnvelope } from '../src/core';
import { BLANK, ROOT, cliRaw, expect, fileUrl, sealExample, tempDir, test, voteThrough } from './helpers';

const CODE = readFileSync(join(ROOT, 'dist', 'envelope.code.txt'), 'utf8').trim();

/** What a browser extension's content script does at document_start (dark mode, grammar checkers, password managers). */
function extensionResidue() {
  const add = () => {
    document.documentElement.setAttribute('data-ext-installed', '1');
    const style = document.createElement('style');
    style.id = 'ext-dark-style';
    style.textContent = 'html{filter:invert(1)}';
    document.documentElement.appendChild(style);
    const script = document.createElement('script');
    script.id = 'ext-injected';
    script.textContent = 'window.__extRan = (window.__extRan || 0) + 1;';
    document.documentElement.appendChild(script);
  };
  if (document.documentElement) add();
  else
    new MutationObserver((_, observer) => {
      if (!document.documentElement) return;
      observer.disconnect();
      add();
    }).observe(document, { childList: true });
}

const RESIDUE = ['ext-dark-style', 'ext-injected', 'data-ext-installed', '__extRan'];

/** Fill the create screen with a two-question trial, seal it, and save the download. */
async function makeTrial(page: Page, file: string, title: string): Promise<string> {
  await expect(page.getByTestId('screen-create')).toBeVisible();
  await page.getByTestId('create-title').locator('input').fill(title);
  for (let i = 0; i < 2; i++) {
    await page.getByTestId(`create-question-${i}`).locator('textarea').fill(`Question ${i + 1}?`);
    await page.getByTestId(`create-treatment-${i}`).locator('textarea').fill(`Treatment answer ${i + 1}`);
    await page.getByTestId(`create-placebo-${i}`).locator('textarea').fill(`Placebo answer ${i + 1}`);
  }
  const download = page.waitForEvent('download');
  await page.getByTestId('create-seal').click();
  await (await download).saveAs(file);
  await expect(page.getByTestId('screen-sealed')).toBeVisible();
  return readFileSync(file, 'utf8');
}

test('trials made in a browser with an extension copy nothing the extension added', async ({ guard }) => {
  const dir = tempDir();
  const blank = readFileSync(BLANK, 'utf8');
  let source = BLANK;
  for (const generation of [2, 3]) {
    const page = await guard.open(fileUrl(source, '#create'));
    // The envelope's CSP blocks the extension's inline script and logs that: expected here.
    page.removeAllListeners('console');
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('Content Security Policy')) guard.problems.push(m.text());
    });
    await page.context().addInitScript(extensionResidue);
    await page.reload();
    expect(
      await page.evaluate(() => [
        document.documentElement.hasAttribute('data-ext-installed'),
        !!document.getElementById('ext-dark-style'),
        !!document.getElementById('ext-injected'),
      ]),
    ).toEqual([true, true, true]);

    const file = join(dir, `gen${generation}.html`);
    const html = await makeTrial(page, file, `Generation ${generation}`);
    for (const residue of RESIDUE) expect(html, `gen${generation} holds no ${residue}`).not.toContain(residue);
    // The new file is the blank envelope plus a trial, byte for byte.
    expect(isBuiltEnvelope(html)).toBe(true);
    expect(injectTrial(html, null)).toBe(blank);
    expect(await envelopeCodeHash(html)).toBe(CODE);
    source = file;
  }

  // Opened in a clean browser, the copy runs only sugarpill's own code.
  const clean = await guard.open(fileUrl(source));
  await expect(clean.getByTestId('screen-intro')).toBeVisible();
  expect(await clean.evaluate(() => (window as unknown as { __extRan?: number }).__extRan)).toBeUndefined();
  expect(await clean.evaluate(() => getComputedStyle(document.documentElement).filter)).toBe('none');
});

test('every envelope shows the same code hash as the published one', async ({ guard }) => {
  const dir = tempDir();
  const sealed = sealExample(dir);
  for (const file of [BLANK, sealed]) {
    const page = await guard.open(fileUrl(file));
    const code = page.getByTestId('code-hash');
    await expect(code).toContainText(`#${CODE.slice(0, 8)}`);
    expect(await code.getAttribute('data-hash')).toBe(CODE);
  }
});

test('the envelope runs under a CSP: no violations in normal use, foreign scripts and connections blocked', async ({
  guard,
}) => {
  const dir = tempDir();
  const watch = async (page: Page) => {
    await page.context().addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { __csp: string[] }).__csp = seen;
      document.addEventListener('securitypolicyviolation', (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    await page.reload();
    return async () => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
  };

  // Create and seal in the blank envelope.
  const creator = await guard.open(fileUrl(BLANK, '#create'));
  const creatorViolations = await watch(creator);
  const file = join(dir, 'csp.html');
  await makeTrial(creator, file, 'CSP check');
  expect(await creatorViolations()).toEqual([]);

  // Vote, guess, lock, see the ballot, count it.
  const voter = await guard.open(fileUrl(file));
  const voterViolations = await watch(voter);
  const ballot = await voteThrough(voter, 2, () => 'pick-1');
  await voter.goto(fileUrl(file, '#tally'));
  await voter.getByTestId('tally-input').fill(ballot);
  await voter.getByTestId('tally-count').click();
  await expect(voter.getByTestId('tally-results')).toBeVisible();
  expect(await voterViolations()).toEqual([]);

  // A script added to the page after load does not run, and nothing can be fetched.
  const csp = await voter.evaluate(() => document.getElementById('sugarpill-csp')?.getAttribute('content'));
  expect(csp).toContain("connect-src 'none'");
  const page = await guard.open(fileUrl(file));
  page.removeAllListeners('console'); // the blocked script and fetch below log console errors on purpose
  const probeViolations = await watch(page);
  const injected = await page.evaluate(() => {
    const s = document.createElement('script');
    s.textContent = 'window.__injected = 1';
    document.head.appendChild(s);
    return (window as unknown as { __injected?: number }).__injected ?? null;
  });
  expect(injected).toBeNull();
  const fetched = await page.evaluate(() =>
    fetch('https://example.com/collect').then(
      () => 'sent',
      () => 'blocked',
    ),
  );
  expect(fetched).toBe('blocked');
  const violations = await probeViolations();
  expect(violations.some((v) => v.startsWith('script-src'))).toBe(true);
  expect(violations.some((v) => v.startsWith('connect-src'))).toBe(true);
});

test('sugarpill verify accepts built envelopes and rejects edited ones', async () => {
  const dir = tempDir();
  expect(cliRaw(['verify', BLANK], dir).status).toBe(0);
  const sealed = sealExample(dir);
  const ok = cliRaw(['verify', sealed], dir);
  expect(ok.status, ok.stdout + ok.stderr).toBe(0);
  expect(ok.stdout).toContain(`#${CODE.slice(0, 8)} matches`);
  expect(cliRaw(['verify', sealed, '--expect', CODE.slice(0, 8)], dir).status).toBe(0);

  const html = readFileSync(sealed, 'utf8');
  const withScript = join(dir, 'with-script.html');
  writeFileSync(withScript, html.replace('<body>', '<body><script>steal()</script>'));
  const extra = cliRaw(['verify', withScript], dir);
  expect(extra.status).toBe(3);
  expect(extra.stdout).toMatch(/✗ Structure/);

  const loosened = join(dir, 'loosened.html');
  writeFileSync(loosened, html.replace("connect-src 'none'", 'connect-src *'));
  const code = cliRaw(['verify', loosened], dir);
  expect(code.status).toBe(3);
  expect(code.stdout).toMatch(/✗ Code/);
});
