import { expect, test } from '@playwright/test';

import { finishMockActions, pauseMockActions } from './pauseMockActions';

const viewports = [
  { variant: 'desktop', viewport: { width: 1920, height: 1080 } },
  { variant: 'mobile', viewport: { width: 390, height: 844 } },
] as const;

const sections = [
  { region: '返事・提出待ち', subject: '返事や提出が必要な卓' },
  { region: '予定されているセッション', subject: '日程' },
  { region: '新着おすすめシナリオ', subject: '新着おすすめシナリオ' },
  { region: '最近の動き', subject: '最近の動き' },
  { region: 'セッションカレンダー', subject: '開催日程' },
  { region: 'ホームを表示できませんでした', subject: '利用者情報' },
] as const;

for (const { variant, viewport } of viewports) {
  test(
    `ホームの取得の失敗と再試行を${viewport.width}pxで確認する`,
    {
      tag: [
        '@case:storybook-home-load-error-retry',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);

      for (const { region, subject } of sections) {
        await test.step(`${region}の「再試行」で取り直す`, async () => {
          const story =
            region === 'ホームを表示できませんでした'
              ? 'unavailable'
              : 'all-sections-load-error';
          await page.goto(
            `/iframe.html?id=pages-home-ホーム--${story}&viewMode=story`,
          );
          const section = page.getByRole('region', {
            name: region,
            exact: true,
          });
          const status = section.getByRole('status');
          const retry = section.getByRole('button', {
            name: '再試行',
            exact: true,
          });
          const message = `${subject}を取得できませんでした`;
          await expect(status).toHaveText(message);
          await expect(retry).toHaveAccessibleDescription(message);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(viewport.width);

          await pauseMockActions(page);
          await retry.click();
          await expect(status).toHaveText('読み込んでいます');
          await finishMockActions(page);
          await expect(status).toHaveText(message);

          await retry.click();
          await expect(
            page.getByRole('region', { name: '返事・提出待ち', exact: true }),
          ).toContainText('2件の申請');
          await expect(
            page.getByRole('button', { name: '再試行', exact: true }),
          ).toHaveCount(0);
        });
      }
    },
  );
}
