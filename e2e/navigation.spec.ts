import { expect, test } from '@playwright/test';

/**
 * グローバルナビゲーションのE2Eテスト
 */
test.describe('グローバルナビゲーション', () => {
  // viewport非依存のナビリンク取得（PC=SideMenu / モバイル=BottomNav、可視な方を選ぶ）
  const navLink = (page: import('@playwright/test').Page, name: string) =>
    page
      .getByRole('navigation')
      .getByRole('link', { name, exact: true })
      .filter({ visible: true });

  test('ヘッダーロゴがリンクとして存在する', async ({ page }) => {
    await page.goto('/scenarios');
    await page.waitForLoadState('domcontentloaded');
    // ロゴはnav外にあるため、「シナプレ管理くん」リンクで特定
    const logo = page.getByRole('link', { name: 'シナプレ管理くん' });
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute('href', '/home');
  });

  test('「シナリオ」ナビリンクが /scenarios に遷移する', async ({ page }) => {
    await page.goto('/sessions');
    await page.waitForLoadState('domcontentloaded');
    await navLink(page, 'シナリオ').click();
    await expect(page).toHaveURL(/\/scenarios/);
  });

  test('「セッション」ナビリンクが /sessions に遷移する', async ({ page }) => {
    await page.goto('/scenarios');
    await page.waitForLoadState('domcontentloaded');
    await navLink(page, 'セッション').click();
    await expect(page).toHaveURL(/\/sessions/);
  });

  test(
    '募集への入口が公開募集へ遷移する',
    {
      tag: [
        '@case:redesign-guest-navigation',
        '@variant:recruitment-entry',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/scenarios');
      const direct = navLink(page, '募集');
      if (await direct.count()) {
        await direct.click();
      } else {
        await page.getByRole('button', { name: 'メニューを開く' }).click();
        await page
          .getByRole('region', { name: 'クイック操作' })
          .getByRole('button', { name: '募集を探す' })
          .click();
      }
      await expect(page).toHaveURL(/\/recruitments$/);
      await expect(
        page.getByRole('heading', { name: '募集', level: 1 }),
      ).toBeVisible();
    },
  );

  test(
    '未ログインのモバイルには検索・ログイン、PCには募集とフィードバックの入口がある',
    {
      tag: [
        '@case:redesign-guest-navigation',
        '@variant:entries-by-device',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/scenarios');
      if ((page.viewportSize()?.width ?? 1280) < 768) {
        await page.getByRole('button', { name: 'メニューを開く' }).click();
        const menu = page.getByRole('region', { name: 'クイック操作' });
        await expect(
          menu.getByRole('button', { name: '募集を探す' }),
        ).toBeVisible();
        await expect(
          menu.getByRole('button', { name: 'シナリオ検索' }),
        ).toBeVisible();
        await expect(
          menu.getByRole('button', { name: 'ログイン' }),
        ).toBeVisible();
      } else {
        const menu = page.getByRole('complementary', {
          name: 'メインナビゲーション',
        });
        await expect(menu.getByRole('link', { name: '募集' })).toBeVisible();
        await expect(
          menu.getByRole('link', { name: 'フィードバック' }),
        ).toBeVisible();
        for (const name of [
          'スケジュール',
          'ユーザー',
          'サービスについて',
          'マイページ',
          '設定',
        ]) {
          await expect(
            menu.getByRole('link', { name, exact: true }),
          ).toHaveCount(0);
        }
      }
    },
  );

  test('未認証時にログインボタンが表示される', async ({ page }) => {
    await page.goto('/scenarios');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByRole('button', { name: 'ログイン' })).toBeVisible();
  });

  test('アクティブなナビリンクが aria-current を持つ', async ({ page }) => {
    await page.goto('/scenarios');
    await page.waitForLoadState('domcontentloaded');
    await expect(navLink(page, 'シナリオ')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
