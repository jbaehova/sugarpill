import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ROOT,
  cardShowing,
  cli,
  countOf,
  emojiLineOf,
  examplePlacebo,
  exampleTreatment,
  expect,
  fileUrl,
  sealExample,
  tempDir,
  test,
  voteThrough,
  type Action,
  type Shown,
} from './helpers';

const ITEMS = 10;

test('CLI-sealed envelope: three blind voters, tally in the browser and in the CLI agree', async ({ guard }) => {
  const dir = tempDir();
  const envelope = sealExample(dir);
  const treatment = exampleTreatment();
  const placebo = examplePlacebo();
  expect(treatment).toHaveLength(ITEMS);

  // Voter 1 clicks the Acme answer every time; voter 2 does the same with the keyboard.
  const pickTreatment =
    (viaKeyboard: boolean) =>
    (shown: Shown): Action => {
      const card = cardShowing(treatment[shown.index]!, shown);
      // The other card must be the sugar pill's answer.
      expect(cardShowing(placebo[shown.index]!, shown)).toBe(card === 1 ? 2 : 1);
      return viaKeyboard ? (`key-${card}` as Action) : (`pick-${card}` as Action);
    };
  // Voter 3: "about the same" on their first five cards, "neither usable" on the rest.
  const undecided = (shown: Shown): Action => (shown.position < 5 ? 'pick-same' : 'key-4');

  // Three people vote at the same time, each in their own browser.
  const ballots = await Promise.all(
    [pickTreatment(false), pickTreatment(true), undecided].map(async (decide) => {
      const page = await guard.open(fileUrl(envelope));
      await expect(page.getByTestId('trial-title')).toHaveText('Acme Assistant vs a sugar pill');
      await expect(page.getByTestId('tamper-banner')).toHaveCount(0);
      return voteThrough(page, ITEMS, decide);
    }),
  );

  // Immediate reveal: the emoji line uses the real arms.
  expect(emojiLineOf(ballots[0]!)).toBe('💊'.repeat(ITEMS));
  expect(emojiLineOf(ballots[1]!)).toBe('💊'.repeat(ITEMS));
  const undecidedLine = emojiLineOf(ballots[2]!);
  expect(countOf(undecidedLine, '⬜')).toBe(5);
  expect(countOf(undecidedLine, '⬛')).toBe(5);
  // Ballots carry the five blinding-check guesses (all "can't tell" here).
  for (const b of ballots) expect(b).toMatch(/SP2\.[0-9a-f]{6}\.[a-z2-7]{4}\.[abtn-]{10}\.(?=[u-]{10}\.)(?:-*u){5}-*\.[0-9a-z]{2}/);

  // A ballot for some other trial, with a valid checksum.
  const core = await import(pathToFileURL(join(ROOT, 'dist', 'index.js')).href);
  const foreign: string = core.encodeBallot({ version: 1, fp: '000000', voter: 'aaaa', choices: Array(ITEMS).fill('A') });

  const chat = [
    '[09:58] Kim: ok here is mine',
    ballots[0],
    '[10:01] Lee: 👍',
    ballots[1],
    '[10:03] Park: done!!',
    ballots[2],
    '[10:04] Kim: (pasting again in case) ' + ballots[0],
    `[10:06] Choi: wrong file, sorry ${foreign}`,
  ].join('\n');

  // Tally in the envelope.
  const page = await guard.open(fileUrl(envelope, '#tally'));
  await page.getByTestId('tally-input').fill(chat);
  await page.getByTestId('tally-count').click();
  const results = page.getByTestId('tally-results');
  await expect(results).toBeVisible();
  await expect(results).toHaveAttribute('data-verdict', 'treatment');
  await expect(page.getByTestId('stat-ballots').locator('.stat-value')).toHaveText('3');
  await expect(page.getByTestId('stat-decisive').locator('.stat-value')).toHaveText('20');
  // Voter 3 never picked a side: 20 of the 30 votes are decisive.
  await expect(page.getByTestId('decisive-share')).toContainText('20 of 30 votes picked a side');
  await expect(page.getByTestId('warnings')).toContainText('1 code(s) rejected');
  await expect(page.getByTestId('warnings')).toContainText('1 duplicate(s) ignored');
  await expect(page.getByTestId('cost-multiple')).toContainText('150');
  await expect(page.getByTestId('prediction')).toContainText('predicted 8 of 10 wins, actual 10');
  await expect(page.getByTestId('ci')).toHaveAttribute('data-method', /^(anytime|two-way-bootstrap)$/);
  await expect(page.getByTestId('usable')).toBeVisible();
  await expect(page.getByTestId('cost-per-usable')).toContainText('Acme Assistant');
  // 15 guesses, all "can't tell": Bang's index is 0, and nobody could name the real AI, so the blind held.
  await expect(page.getByTestId('blinding')).toBeVisible();
  await expect(page.getByTestId('blinding')).toHaveAttribute('data-status', 'held');
  await expect(page.getByTestId('blinding-index')).toHaveText('0.00');
  // No named guesses, so there is nothing to compare with the voters' own picks.
  await expect(page.getByTestId('blinding-follows-pick')).toHaveCount(0);

  // Tally the same text with the CLI.
  const ballotFile = join(dir, 'chat.txt');
  writeFileSync(ballotFile, chat);
  const json = JSON.parse(cli(['tally', envelope, ballotFile, '--json'], dir));
  expect(json.ballots).toBe(3);
  expect(json.decisive).toBe(20);
  expect(json.verdict).toBe('treatment');
  expect(json.votes).toMatchObject({ treatment: 20, placebo: 0, tie: 5, neither: 5, total: 30 });
  expect(json.decisiveShare).toBeCloseTo(20 / 30);
  expect(json.blinding).toMatchObject({ named: 0, unsure: 15, status: 'held', followsPick: null, byQuality: false });

  const human = cli(['tally', envelope, ballotFile], dir);
  expect(human).toMatch(/beats the sugar pill/i);
});

