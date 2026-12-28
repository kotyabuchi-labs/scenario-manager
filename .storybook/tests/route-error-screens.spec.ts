import { expect, test } from '@playwright/test';

const viewports = [
  { variant: 'desktop', viewport: { width: 1920, height: 1080 } },
  { variant: 'mobile', viewport: { width: 390, height: 844 } },
] as const;

const routes = [
  { name: '募集', message: 'セッションの取得に失敗しました' },
  { name: 'セッション', message: 'セッションの取得に失敗しました' },
  { name: '公開プロフィール', message: '公開プロフィールの取得に失敗しました' },
  {
    name: 'プロフィール設定',
    message: 'プロフィールの取得に失敗しました',
  },
  {
    name: 'チャンネル構成',
    message: 'チャンネル構成の取得に失敗しました',
  },
  { name: 'シナリオの詳細', message: 'シナリオを読み込めませんでした' },
  {
    name: 'シナリオの登録',
    message: 'ゲームシステムとタグの取得に失敗しました',
  },
  {
    name: 'シナリオの編集',
    message: 'シナリオの編集に必要な情報の取得に失敗しました',
  },
  {
    name: 'フィードバック詳細',
    message: 'フィードバックを取得できませんでした',
  },
  {
    name: '作成ページ',
    message: '利用者を確認できませんでした。時間をおいて再度お試しください',
  },
  {
    name: 'シナリオの一覧',
    message: 'システムとタグの一覧を取得できませんでした',
  },
] as const;

for (const { variant, viewport } of viewports) {
  test(
    `11画面のエラーと再試行を${viewport.width}pxで確認する`,
    {
      tag: [
        '@case:storybook-route-error-retry',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(
        '/iframe.html?id=pages-route-errors--retry&viewMode=story',
      );
      const canvas = page.getByRole('main');

      for (const { name, message } of routes) {
        await test.step(`${name}のエラーを表示し、専用のretryを呼ぶ`, async () => {
          const region = canvas.getByRole('region', { name, exact: true });
          const alert = region.getByRole('alert');
          await expect(alert.getByText(message, { exact: true })).toBeVisible();
          await expect(region).toHaveAttribute('data-retry-count', '0');
          await alert
            .getByRole('button', { name: '再試行', exact: true })
            .click();
          await expect(region).toHaveAttribute('data-retry-count', '1');
        });
      }

      await expect(canvas.locator('[data-retry-count]')).toHaveCount(
        routes.length,
      );
      await expect(canvas.locator('[data-retry-count="1"]')).toHaveCount(
        routes.length,
      );
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);
    },
  );
}
