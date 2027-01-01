import { expect, test } from '@playwright/test';

/**
 * 未ログインのユーザーが認証を必要とする画面を直接開くテスト
 * 認証なしプロジェクト（chromium / mobile-chrome）で実行
 */
test.describe('ログインが必要な画面の認証案内', () => {
  for (const [path, title, message, caseId] of [
    [
      '/profile',
      'プロフィール設定',
      'プロフィールを編集するにはログインが必要です',
      'guest-profile-login-prompt',
    ],
    [
      '/settings',
      'アプリ設定',
      'アプリ設定を開くにはログインが必要です',
      'guest-settings-login-prompt',
    ],
    [
      '/settings/channel-templates',
      'チャンネル構成',
      'チャンネル構成を編集するにはログインが必要です',
      'guest-channel-templates-login-prompt',
    ],
    [
      '/scenarios/new',
      'シナリオ登録',
      'シナリオを登録するにはログインが必要です',
      'guest-scenario-new-login-prompt',
    ],
    [
      '/sessions/new',
      '新規セッション',
      'セッションを作成するにはログインが必要です',
      'guest-session-new-login-prompt',
    ],
  ] as const) {
    test(
      `未ログインで ${path} を開くとログインを案内する`,
      {
        tag: [
          `@case:${caseId}`,
          '@variant:guest-direct-navigation',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await page.goto(path);

        const loginName = 'ログイン / 新規登録';
        const dialog = page.getByRole('dialog', {
          name: loginName,
          exact: true,
        });
        const later = dialog.getByRole('button', {
          name: '閉じる',
          exact: true,
        });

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
  }
});
