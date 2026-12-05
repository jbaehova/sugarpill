import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BLANK, EXAMPLE_TITLE, expect, fileUrl, sealExample, tempDir, test, voteThrough } from './helpers';

const HOSTILE = [
  {
    question: 'Hostile markup 1',
    treatment: '<img src=x onerror="window.__pwned=1"> **bold stays markdown**',
    placebo: '</script><script>window.__pwned=2</script>',
    literal: ['<img src=x onerror="window.__pwned=1">', '</script><script>window.__pwned=2</script>'],
  },
  {
    question: 'Hostile markup 2',
    treatment: '[click me](javascript:window.__pwned=3)',
    placebo: '<iframe src="https://example.com/"></iframe><style>body{display:none}</style>',
    literal: ['<iframe src="https://example.com/"></iframe>'],
  },
  {
    question: 'Replacement patterns',
    treatment: 'Keep $& and $1 and $$ and $` literally',
    placebo: 'Plain answer',
    literal: ['Keep $& and $1 and $$ and $` literally'],
  },
];

test('hostile answers render as text, never execute, and cannot break out of the file', async ({ guard }) => {
  const dir = tempDir();
  const creator = await guard.open(fileUrl(BLANK));
  await creator.getByTestId('create-title').locator('input').fill('Hostile input');
  for (const [i, item] of HOSTILE.entries()) {
    await creator.getByTestId(`create-question-${i}`).locator('textarea').fill(item.question);
    await creator.getByTestId(`create-treatment-${i}`).locator('textarea').fill(item.treatment);
    await creator.getByTestId(`create-placebo-${i}`).locator('textarea').fill(item.placebo);
  }
  const download = creator.waitForEvent('download');
  await creator.getByTestId('create-seal').click();
  const file = join(dir, 'hostile.html');
  await (await download).saveAs(file);

  // Only the trial tag, the app bundle and the license notices close a script: answer text never does.
  const html = readFileSync(file, 'utf8');
  expect(html.match(/<\/script/gi)).toHaveLength(3);

  const voter = await guard.open(fileUrl(file));
  expect(
    await voter.evaluate(() => [...document.querySelectorAll('script')].map((s) => `${s.id} ${s.type}`)),
  ).toEqual(['sugarpill-trial application/json', 'sugarpill-app module', 'sugarpill-notices text/plain']);
  expect(
    await voter.evaluate(() => document.getElementById('sugarpill-trial')?.getAttribute('type')),
  ).toBe('application/json');
  await voteThrough(
    voter,
    HOSTILE.length,
    () => 'pick-1',
    async (shown) => {
      const item = HOSTILE[shown.index]!;
      const cards = voter.locator('[data-testid="answer-1"], [data-testid="answer-2"]');
      await expect(cards.locator('img, iframe, script, style, a[href^="javascript"]')).toHaveCount(0);
      const shownText = shown.answer1 + '\n' + shown.answer2;
      for (const literal of item.literal) expect(shownText).toContain(literal);
      if (shown.index === 0) await expect(cards.locator('strong')).toHaveText('bold stays markdown');
    },
  );
  expect(await voter.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  await expect(voter.locator('body')).toBeVisible();
});

test('a file edited after sealing shows the tamper warning', async ({ guard }) => {
  const dir = tempDir();
  const envelope = sealExample(dir);

  const intact = await guard.open(fileUrl(envelope));
  await expect(intact.getByTestId('screen-intro')).toBeVisible();
  await expect(intact.getByTestId('tamper-banner')).toHaveCount(0);

  const html = readFileSync(envelope, 'utf8');
  const needle = `"title":"${EXAMPLE_TITLE}"`;
  expect(html).toContain(needle);
  const tampered = join(dir, 'tampered.html');
  writeFileSync(tampered, html.replace(needle, `"title":"${EXAMPLE_TITLE} (edited)"`));

  const page = await guard.open(fileUrl(tampered));
  await expect(page.getByTestId('tamper-banner')).toBeVisible();
  await expect(page.getByTestId('trial-title')).toHaveText(`${EXAMPLE_TITLE} (edited)`);
});
