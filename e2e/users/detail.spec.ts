import { expect, test } from '@playwright/test';

/** 利用者のページ。認証なしの構成（chromium / mobile-chrome）で実行する。 */
test.describe('利用者のページ', () => {
  test(
    '存在しない利用者のページは、題名と画面の両方で、見つからないことを伝える',
    {
      tag: [
        '@case:user-detail-not-found',
        '@variant:not-found',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/users/01KD0000000000000000000009');

      await expect(page).toHaveTitle('ユーザーが見つかりません');
      await expect(
        page.getByText('This page could not be found.', { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('region', { name: '遊んだセッション' }),
      ).toHaveCount(0);
    },
  );
});
