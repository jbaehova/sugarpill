import { join } from 'node:path';
import { BLANK, emojiLineOf, expect, fileUrl, tempDir, test, voteThrough } from './helpers';

const ITEMS = [
  ['How many vacation days do new hires get?', '15 days in the first year, rising to 20 after three years.', 'Usually between 10 and 20 days.'],
  ['What is the deadline for travel claims?', '30 days after the trip ends.', 'Check your company policy.'],
  ['Can I expense a home office monitor?', 'Yes, up to $250 every three years.', 'Many companies reimburse some equipment.'],
  ['Who approves overtime?', 'Your direct manager, in the HR portal, before the overtime is worked.', 'Typically a manager.'],
] as const;

test('no-code path: create a sealed trial in the blank envelope, vote, reveal with the code', async ({ guard }) => {
  const dir = tempDir();

  // Creator: blank envelope → Create.
  const creator = await guard.open(fileUrl(BLANK));
  await expect(creator.getByTestId('screen-create')).toBeVisible();
  await creator.getByTestId('create-title').locator('input').fill('HR bot vs a sugar pill');
  await creator.getByTestId('create-treatment-label').locator('input').fill('HR bot');
  await creator.getByTestId('create-placebo-label').locator('input').fill('Small model');
  await creator.getByTestId('create-treatment-cost').locator('input').fill('0.05');
  await creator.getByTestId('create-placebo-cost').locator('input').fill('0.001');
  // The blank form has three rows; add one more.
  await creator.getByTestId('create-add-item').click();
  for (const [i, [question, treatment, placebo]] of ITEMS.entries()) {
    await creator.getByTestId(`create-question-${i}`).locator('textarea').fill(question);
    await creator.getByTestId(`create-treatment-${i}`).locator('textarea').fill(treatment);
    await creator.getByTestId(`create-placebo-${i}`).locator('textarea').fill(placebo);
  }
  // With the questions filled in, the form says how big a preference this many questions can show.
  await expect(creator.getByTestId('create-plan')).toContainText('With 4 questions, a verdict needs at least');
  await creator.getByTestId('create-prediction').locator('input').fill('3');
  await creator.getByTestId('create-reveal-creator').click();

  const download = creator.waitForEvent('download');
  await creator.getByTestId('create-seal').click();
  const file = join(dir, (await download).suggestedFilename());
  await (await download).saveAs(file);
  expect(file).toMatch(/\.html$/);

  await expect(creator.getByTestId('screen-sealed')).toBeVisible();
  const code = (await creator.getByTestId('sealed-reveal-code').innerText()).trim();
  expect(code).toMatch(/^[A-Z2-7]{4}-[A-Z2-7]{4}-[A-Z2-7]{4}$/);
  const fingerprint = (await creator.getByTestId('sealed-fingerprint').innerText()).trim();
  expect(fingerprint).toMatch(/^#?[0-9a-f]{8}$/);

  // Voter: opens the downloaded file. Results stay sealed.
  const voter = await guard.open(fileUrl(file));
  await expect(voter.getByTestId('trial-title')).toHaveText('HR bot vs a sugar pill');
  const ballot = await voteThrough(voter, ITEMS.length, (s) => (s.position % 2 ? 'pick-2' : 'pick-1'));
  expect(emojiLineOf(ballot)).toBe('🔒'.repeat(ITEMS.length));
  await expect(voter.getByTestId('sealed-note')).toBeVisible();
  await expect(voter.getByTestId('reveal-list')).toHaveCount(0);

  // Counting: wrong code fails, the right one (typed sloppily) opens the results.
  const counter = await guard.open(fileUrl(file, '#tally'));
  await counter.getByTestId('tally-input').fill(`here you go\n${ballot}\n`);
  await counter.getByTestId('reveal-code-input').fill('AAAA-BBBB-CCCC');
  await counter.getByTestId('tally-count').click();
  await expect(counter.getByTestId('tally-error')).toContainText('reveal code');
  await expect(counter.getByTestId('tally-results')).toHaveCount(0);

  await counter.getByTestId('reveal-code-input').fill(code.toLowerCase().replace(/-/g, ' '));
  await counter.getByTestId('tally-count').click();
  await expect(counter.getByTestId('tally-results')).toBeVisible();
  await expect(counter.getByTestId('tally-error')).toHaveCount(0);
  await expect(counter.getByTestId('stat-ballots').locator('.stat-value')).toHaveText('1');
  await expect(counter.getByTestId('stat-decisive').locator('.stat-value')).toHaveText(String(ITEMS.length));
  await expect(counter.getByTestId('tally-results')).toHaveAttribute('data-verdict', 'not-enough');
  // With fewer than 10 decisive votes, the numbers that compare the two arms wait.
  await expect(counter.getByTestId('prediction')).toContainText(`predicted 3 of ${ITEMS.length}`);
  await expect(counter.getByTestId('prediction')).toContainText('actual count shows once there are 10 decisive votes');
  await expect(counter.getByTestId('cost-too-early')).toBeVisible();
  await expect(counter.getByTestId('cost-per-usable')).toHaveCount(0);
  await expect(counter.getByTestId('cost-multiple')).toContainText('50');
});
