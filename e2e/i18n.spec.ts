import type { Page } from '@playwright/test';
import { expect, fileUrl, sealExample, tempDir, test } from './helpers';

/** The language button in the Cloudscape top navigation (named by its aria-label in either language). */
const langToggle = (page: Page) => page.getByRole('button', { name: /^(Switch language to Korean|영어로 바꾸기)$/ });

test('the language toggle switches between English and Korean and is remembered', async ({ guard }) => {
  const envelope = sealExample(tempDir());

  const page = await guard.open(fileUrl(envelope));
  await expect(page.getByTestId('start-vote')).toHaveText('Start');
  await expect(langToggle(page)).toHaveText('한국어');

  await langToggle(page).click();
  await expect(page.getByTestId('start-vote')).toHaveText('시작');
  await expect(langToggle(page)).toHaveText('English');

  await page.reload();
  await expect(page.getByTestId('start-vote')).toHaveText('시작');

  await langToggle(page).click();
  await expect(page.getByTestId('start-vote')).toHaveText('Start');
});

test('a Korean browser opens in Korean', async ({ guard }) => {
  const envelope = sealExample(tempDir());
  const page = await guard.open(fileUrl(envelope), { locale: 'ko-KR' });
  await expect(page.getByTestId('start-vote')).toHaveText('시작');
  await page.goto(fileUrl(envelope, '#tally'));
  await expect(page.getByTestId('tally-count')).not.toHaveText('Count');
});
