import { expect, test } from '@playwright/test';

/**
 * 未ログインのユーザーがインポート画面を直接開くテスト
 * 認証なしプロジェクト（chromium / mobile-chrome）で実行
 */
test.describe('インポート画面の認証案内', () => {
  test(
    '未ログインでもクエリを保持したままログインを案内する',
    {
      tag: [
        '@case:guest-scenario-import-login-prompt',
        '@variant:guest-direct-navigation',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const path = '/scenarios/import?url=https%3A%2F%2Fexample.com%2Fscenario';
      const title = '配布ページから読み込む';
      const message = 'シナリオを取り込むにはログインが必要です';

      await page.goto(path);

      const loginName = 'ログイン / 新規登録';
      const dialog = page.getByRole('dialog', { name: loginName, exact: true });
      const later = dialog.getByRole('button', { name: 'あとで', exact: true });

      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(message, { exact: true })).toBeVisible();
      await expect(page).toHaveURL(path);
      await later.click();
      await expect(dialog).toBeHidden();

      const region = page.getByRole('region', { name: title, exact: true });
      await expect(
        region.getByRole('heading', { name: title, exact: true, level: 1 }),
      ).toBeVisible();
      await expect(region.getByText(message, { exact: true })).toBeVisible();
      const loginButton = region.getByRole('button', {
        name: loginName,
        exact: true,
      });
      await expect(loginButton).toBeVisible();
      await loginButton.click();
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(message, { exact: true })).toBeVisible();
      await expect(page).toHaveURL(path);
      await later.click();
      await expect(dialog).toBeHidden();

      const top = region.getByRole('link', {
        name: 'トップへ戻る',
        exact: true,
      });
      await expect(top).toHaveAttribute('href', '/');
      await top.click();
      await expect(page).toHaveURL('/');
    },
  );
});
