import { expect, fileUrl, sealExample, tempDir, test, voteThrough } from './helpers';

test('an immediate-reveal ballot is locked before the reveal and cannot be changed after it', async ({ guard }) => {
  const envelope = sealExample(tempDir());
  const page = await guard.open(fileUrl(envelope));

  // Before locking, the voter can still go back and change answers, and nothing is revealed.
  await page.getByTestId('start-vote').click();
  for (let i = 0; i < 10; i++) await page.getByTestId('pick-1').click();
  await expect(page.getByTestId('lock-reveal')).toBeVisible();
  await expect(page.getByTestId('ballot-text')).toHaveCount(0);
  await expect(page.getByTestId('reveal-list')).toHaveCount(0);
  await page.getByTestId('edit-ballot').click();
  await expect(page.getByTestId('screen-vote')).toBeVisible();

  // Finish again, lock, and see the reveal.
  for (let i = 0; i < 10; i++) await page.getByTestId('pick-2').click();
  await page.getByTestId('lock-reveal').click();
  await expect(page.getByTestId('reveal-list')).toBeVisible();
  const ballot = await page.getByTestId('ballot-text').innerText();
  await expect(page.getByTestId('edit-ballot')).toHaveCount(0);

  // Going back to the vote screen by URL lands on the locked ballot, unchanged, even after a reload.
  await page.goto(fileUrl(envelope, '#vote'));
  await expect(page.getByTestId('screen-done')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('ballot-text')).toHaveText(ballot);
});

test('creator-reveal ballots stay editable because nothing is revealed', async ({ guard }) => {
  const envelope = sealExample(tempDir(), ['--reveal', 'creator']);
  const page = await guard.open(fileUrl(envelope));
  await voteThrough(page, 10, () => 'pick-1');
  await expect(page.getByTestId('lock-reveal')).toHaveCount(0);
  await expect(page.getByTestId('edit-ballot')).toBeVisible();
});
