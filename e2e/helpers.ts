import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const CLI = join(ROOT, 'dist', 'cli.js');
export const BLANK = join(ROOT, 'dist', 'envelope.html');
export const EXAMPLES = join(ROOT, 'examples');

for (const built of [CLI, BLANK]) {
  if (!existsSync(built)) throw new Error(`${built} is missing: run \`npm run build\` (npm run e2e does it for you)`);
}

export const fileUrl = (path: string, hash = '') => pathToFileURL(path).href + hash;

export function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'sugarpill-e2e-'));
}

/** Run the built CLI; throws with its output on a non-zero exit. */
export function cli(args: string[], cwd: string): string {
  return execFileSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Run the built CLI and return stdout/stderr/status without throwing. */
export function cliRaw(args: string[], cwd: string) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
}

/** Same split rule as the runner: lines that are exactly `---`, else one entry per non-empty line. */
export function readEntries(path: string): string[] {
  const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  const parts = /^---$/m.test(text) ? text.split(/^---$/m) : text.split('\n');
  return parts.map((p) => p.trim()).filter(Boolean);
}

export const EXAMPLE_TITLE = 'Acme Assistant vs a sugar pill';
export const exampleTreatment = () => readEntries(join(EXAMPLES, 'answers-treatment.txt'));
export const examplePlacebo = () => readEntries(join(EXAMPLES, 'answers-placebo.txt'));

/** Seal the made-up Acme trial from examples/ with file: arms. Returns the envelope path. */
export function sealExample(dir: string, extra: string[] = []): string {
  const out = join(dir, 'acme.html');
  cli(
    [
      'seal',
      '--questions', join(EXAMPLES, 'questions.txt'),
      '--treatment', `file:${join(EXAMPLES, 'answers-treatment.txt')}`,
      '--treatment-label', 'Acme Assistant',
      '--treatment-cost', '0.12',
      '--placebo', `file:${join(EXAMPLES, 'answers-placebo.txt')}`,
      '--placebo-label', 'Small plain model',
      '--placebo-cost', '0.0008',
      '--title', EXAMPLE_TITLE,
      '--predict', '8',
      '--out', out,
      ...extra,
    ],
    dir,
  );
  return out;
}

type Open = (url: string, opts?: { locale?: string }) => Promise<Page>;

/**
 * `guard.open()` gives each simulated person a fresh browser context (own storage),
 * and fails the test on any network request, page error or console error.
 */
export const test = base.extend<{ guard: { open: Open; problems: string[] } }>({
  guard: async ({ browser }, use) => {
    const problems: string[] = [];
    const contexts: BrowserContext[] = [];
    const open: Open = async (url, opts = {}) => {
      const context = await browser.newContext({
        acceptDownloads: true,
        locale: opts.locale ?? 'en-US',
        viewport: { width: 1280, height: 860 },
      });
      contexts.push(context);
      context.on('request', (r) => {
        if (!/^(file|data|blob|about):/.test(r.url())) problems.push(`network request: ${r.url()}`);
      });
      const page = await context.newPage();
      page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
      });
      await page.goto(url);
      return page;
    };
    await use({ open, problems });
    await Promise.all(contexts.map((c) => c.close()));
    expect(problems, 'no network requests, page errors or console errors').toEqual([]);
  },
});
export { expect };

export type Action = 'pick-1' | 'pick-2' | 'pick-same' | 'pick-neither' | 'key-1' | 'key-2' | 'key-3' | 'key-4';

export interface Shown {
  /** 0-based canonical item index (from data-item-id "q<n>"). */
  index: number;
  /** 0-based position in this voter's random order. */
  position: number;
  answer1: string;
  answer2: string;
}

export type GuessAction = 'guess-1' | 'guess-2' | 'guess-unsure';

/**
 * Click Start and answer every card; `decide` sees what is on screen. After voting,
 * answer the blinding-check guesses with `guess` (default: can't tell). Returns the ballot text.
 */
export async function voteThrough(
  page: Page,
  count: number,
  decide: (shown: Shown) => Action,
  inspect?: (shown: Shown) => Promise<void>,
  guess: (shown: Shown) => GuessAction = () => 'guess-unsure',
): Promise<string> {
  await page.getByTestId('start-vote').click();
  for (let position = 0; position < count; position++) {
    const screen = page.getByTestId('screen-vote');
    await expect(screen).toBeVisible();
    const id = (await screen.getAttribute('data-item-id')) ?? '';
    const shown: Shown = {
      index: Number(id.replace(/^q/, '')) - 1,
      position,
      answer1: await page.getByTestId('answer-1').locator('.answer-body').innerText(),
      answer2: await page.getByTestId('answer-2').locator('.answer-body').innerText(),
    };
    if (inspect) await inspect(shown);
    const action = decide(shown);
    if (action.startsWith('key-')) await page.keyboard.press(action.slice(4));
    else await page.getByTestId(action).click();
    // Wait until the card changed (or the vote screen is gone).
    await page.waitForFunction(
      (prev) => document.querySelector('[data-testid="screen-vote"]')?.getAttribute('data-item-id') !== prev,
      id,
    );
  }
  await answerGuesses(page, guess);
  await expect(page.getByTestId('screen-done')).toBeVisible();
  // Immediate-reveal trials ask the voter to lock the ballot before revealing.
  const lock = page.getByTestId('lock-reveal');
  const text = page.getByTestId('ballot-text');
  await expect(lock.or(text)).toBeVisible();
  if (await lock.isVisible()) await lock.click();
  return (await text.innerText()).trim();
}

/** Answer every blinding-check guess (GUESS_ITEMS = 5 cards, fewer when the trial has fewer questions) until the done screen shows. */
export async function answerGuesses(page: Page, guess: (shown: Shown) => GuessAction): Promise<number> {
  const screen = page.getByTestId('screen-guess');
  const done = page.getByTestId('screen-done');
  let answered = 0;
  for (;;) {
    await expect(screen.or(done)).toBeVisible();
    if (await done.isVisible()) return answered;
    const id = (await screen.getAttribute('data-item-id')) ?? '';
    const shown: Shown = {
      index: Number(id.replace(/^q/, '')) - 1,
      position: answered,
      answer1: await page.getByTestId('answer-1').locator('.answer-body').innerText(),
      answer2: await page.getByTestId('answer-2').locator('.answer-body').innerText(),
    };
    await page.getByTestId(guess(shown)).click();
    answered++;
    await page.waitForFunction(
      (prev) => document.querySelector('[data-testid="screen-guess"]')?.getAttribute('data-item-id') !== prev,
      id,
    );
  }
}

const words = (s: string) => new Set(s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

function jaccard(a: Set<string>, b: Set<string>): number {
  let both = 0;
  for (const w of a) if (b.has(w)) both++;
  const union = a.size + b.size - both;
  return union === 0 ? 1 : both / union;
}

/**
 * Which on-screen card (1 or 2) shows the given raw (markdown) answer.
 * Compares word sets, so markdown markup doesn't matter.
 */
export function cardShowing(raw: string, shown: Shown): 1 | 2 {
  const target = words(raw);
  const s1 = jaccard(words(shown.answer1), target);
  const s2 = jaccard(words(shown.answer2), target);
  expect(Math.max(s1, s2), 'one card clearly shows the expected answer').toBeGreaterThan(0.8);
  expect(Math.abs(s1 - s2), 'the two cards are distinguishable').toBeGreaterThan(0.2);
  return s1 > s2 ? 1 : 2;
}

/** The ballot's emoji line (one emoji per question), without the brand header. */
export function emojiLineOf(ballot: string): string {
  const line = ballot.split('\n').map((l) => l.trim()).find((l) => /^(?:💊|🍬|⬜|⬛|▫️|🔒)+$/u.test(l));
  expect(line, `ballot has an emoji line:\n${ballot}`).toBeDefined();
  return line!;
}

/** Count occurrences of a (possibly multi-code-unit) emoji. */
export const countOf = (text: string, emoji: string) => text.split(emoji).length - 1;
