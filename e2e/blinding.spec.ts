import { answerGuesses, expect, fileUrl, sealExample, tempDir, test, voteThrough } from './helpers';

test('an immediate-reveal ballot is locked before the reveal and cannot be changed after it', async ({ guard }) => {
  const envelope = sealExample(tempDir());
  const page = await guard.open(fileUrl(envelope));

  // Before locking, the voter can still go back and change answers, and nothing is revealed.
  await page.getByTestId('start-vote').click();
  for (let i = 0; i < 10; i++) await page.getByTestId('pick-1').click();
  // The blinding check comes right after voting: five "which one was the real AI?" guesses.
  await expect(page.getByTestId('screen-guess')).toBeVisible();
  expect(await answerGuesses(page, (s) => (s.position === 0 ? 'guess-1' : s.position === 1 ? 'guess-2' : 'guess-unsure'))).toBe(5);
  await expect(page.getByTestId('lock-reveal')).toBeVisible();
  await expect(page.getByTestId('ballot-text')).toHaveCount(0);
  await expect(page.getByTestId('reveal-list')).toHaveCount(0);
  await page.getByTestId('edit-ballot').click();
  await expect(page.getByTestId('screen-vote')).toBeVisible();

  // Finish again (guesses are kept, so no second check), lock, and see the reveal.
  for (let i = 0; i < 10; i++) await page.getByTestId('pick-2').click();
  await page.getByTestId('lock-reveal').click();
  await expect(page.getByTestId('reveal-list')).toBeVisible();
  const ballot = await page.getByTestId('ballot-text').innerText();
  // Anchor on the whole code: the choices ("abba…") would also match a bare guesses pattern.
  const code = ballot.match(/SP2\.[0-9a-f]{6}\.[a-z2-7]{4}\.[ab]{10}\.([abu-]{10})\.[0-9a-z]{2}/);
  expect(code, 'an SP2 code with 10 choices and 10 guess slots').not.toBeNull();
  expect(code![1]!.replace(/-/g, '')).toHaveLength(5);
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
