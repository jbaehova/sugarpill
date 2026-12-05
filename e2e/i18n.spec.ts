import { expect, fileUrl, sealExample, tempDir, test } from './helpers';

test('the language toggle switches between English and Korean and is remembered', async ({ guard }) => {
  const envelope = sealExample(tempDir());

  const page = await guard.open(fileUrl(envelope));
  await expect(page.getByTestId('start-vote')).toHaveText('Start');
  await expect(page.getByTestId('lang-toggle')).toHaveText('한국어');

  await page.getByTestId('lang-toggle').click();
  await expect(page.getByTestId('start-vote')).toHaveText('시작');
  await expect(page.getByTestId('lang-toggle')).toHaveText('English');

  await page.reload();
  await expect(page.getByTestId('start-vote')).toHaveText('시작');

  await page.getByTestId('lang-toggle').click();
  await expect(page.getByTestId('start-vote')).toHaveText('Start');
});

test('a Korean browser opens in Korean', async ({ guard }) => {
  const envelope = sealExample(tempDir());
  const page = await guard.open(fileUrl(envelope), { locale: 'ko-KR' });
  await expect(page.getByTestId('start-vote')).toHaveText('시작');
  await page.goto(fileUrl(envelope, '#tally'));
  await expect(page.getByTestId('tally-count')).not.toHaveText('Count');
});
