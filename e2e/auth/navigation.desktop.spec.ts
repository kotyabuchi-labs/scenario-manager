import { expect, test } from '@playwright/test';

/**
 * PC（lg以上）のヘッダーにだけあるユーザーメニューのE2Eテスト
 */
test.describe('認証済みナビゲーション（PC）', () => {
  test(
    'PCのユーザーメニューにログアウトがある',
    {
      tag: [
        '@case:redesign-auth-navigation-user-menu',
        '@variant:logout-item',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/scenarios');
      await page.getByRole('button', { name: /^ユーザーメニュー: / }).click();
      await expect(
        page.getByRole('menuitem', { name: 'ログアウト' }),
      ).toBeVisible();
      // 共有のテストユーザーのセッションを壊さないよう、ログアウトは実行しない
      await page.keyboard.press('Escape');
    },
  );
});
