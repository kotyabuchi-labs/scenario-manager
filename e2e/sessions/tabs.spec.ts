import { expect, test } from '@playwright/test';

import { SessionsPage } from '../pages/sessions-page';

/**
 * セッション タブナビゲーションのE2Eテスト
 */
test.describe('セッション一覧のURL互換', () => {
  test(
    '旧公開URLは検索条件を保持して募集へ移行する',
    {
      tag: [
        '@case:redesign-guest-legacy-public-tab-url',
        '@variant:with-query',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/sessions?tab=public&q=深淵&publicSort=created_desc');
      await expect(page).toHaveURL(/\/recruitments\?/);
      const url = new URL(page.url());
      expect(url.searchParams.get('q')).toBe('深淵');
      expect(url.searchParams.get('publicSort')).toBe('created_desc');
      expect(url.searchParams.has('tab')).toBe(false);
      const sessionsPage = new SessionsPage(page);
      await expect(sessionsPage.resultCount).toBeVisible();
      await expect(
        sessionsPage.listPane.getByRole('button', {
          name: '深淵の条件を外す',
          exact: true,
        }),
      ).toBeVisible();
    },
  );

  test(
    '旧公開タブのURLは募集一覧に移る',
    {
      tag: [
        '@case:redesign-guest-legacy-public-tab-url',
        '@variant:tab-only',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/sessions?tab=public');
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === '/recruitments' && !url.searchParams.has('tab'),
      );
      await expect(new SessionsPage(page).resultCount).toBeVisible();
    },
  );

  for (const [tab, path, message] of [
    ['upcoming', '/sessions', '参加予定を確認するにはログインが必要です'],
    [
      'history',
      '/sessions/history',
      '参加履歴を確認するにはログインが必要です',
    ],
  ] as const) {
    test(
      `旧${tab} URLから${path}へ移行し未認証案内を表示する`,
      {
        tag: [
          `@case:legacy-guest-session-${tab}-login`,
          '@variant:login-required',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await page.goto(`/sessions?tab=${tab}`);
        await expect(page).toHaveURL(path);
        // Suspenseの差し込み前は隠し要素にも同じ案内が残るため、可視要素で確認する。
        await expect(
          page.getByText(message, { exact: true }).filter({ visible: true }),
        ).toBeVisible();
      },
    );
  }
});
