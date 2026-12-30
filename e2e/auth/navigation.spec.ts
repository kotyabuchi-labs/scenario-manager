import { expect, test } from '@playwright/test';

/**
 * 認証済みナビゲーションのE2Eテスト
 */
test.describe('認証済みナビゲーション', () => {
  // PC=ヘッダー右上のユーザーメニュー / モバイル=ヘッダーのアバター（マイページ）。可視な方を選ぶ
  const userControl = (page: import('@playwright/test').Page) =>
    page
      .getByRole('button', { name: /^ユーザーメニュー: / })
      .or(
        page
          .getByRole('banner')
          .getByRole('link', { name: 'マイページ', exact: true }),
      )
      .filter({ visible: true });

  test(
    'ログイン中のユーザー導線が表示される',
    {
      tag: [
        '@case:legacy-auth-navigation-avatar',
        '@variant:avatar-control',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/scenarios');
      await page.waitForLoadState('domcontentloaded');
      await expect(userControl(page)).toBeVisible();
    },
  );

  test(
    'アバターからプロフィール設定に遷移する',
    {
      tag: [
        '@case:redesign-auth-navigation',
        '@variant:avatar-to-profile',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/scenarios');
      await page.waitForLoadState('domcontentloaded');
      const control = userControl(page);
      const isUserMenu = (
        (await control.getAttribute('aria-label')) ?? ''
      ).startsWith('ユーザーメニュー');
      await control.click();
      if (isUserMenu) {
        await page.getByRole('menuitem', { name: 'プロフィール設定' }).click();
      } else {
        // モバイルはアバターでマイページを開き、そこから設定へ進む
        await page.getByRole('link', { name: 'プロフィールを編集' }).click();
      }
      await expect(page).toHaveURL(/\/profile$/);
      await expect(
        page.getByRole('heading', { name: 'プロフィール設定', level: 1 }),
      ).toBeVisible();
    },
  );

  test(
    'アバターからアプリ設定に遷移する',
    {
      tag: [
        '@case:redesign-auth-navigation',
        '@variant:avatar-to-settings',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/scenarios');
      await page.waitForLoadState('domcontentloaded');
      const control = userControl(page);
      const isUserMenu = (
        (await control.getAttribute('aria-label')) ?? ''
      ).startsWith('ユーザーメニュー');
      await control.click();
      if (isUserMenu) {
        await page.getByRole('menuitem', { name: 'アプリ設定' }).click();
      } else {
        // モバイルはアバターでマイページを開き、そこから設定へ進む
        await page
          .getByRole('main')
          .getByRole('link', { name: 'アプリ設定', exact: true })
          .click();
      }
      await expect(page).toHaveURL(/\/settings$/);
      await expect(
        page.getByRole('heading', { name: 'アプリ設定', level: 1 }),
      ).toBeVisible();
    },
  );

  test(
    'マイページは本人の公開プロフィールを開き、現在地になる',
    {
      tag: [
        '@case:redesign-auth-navigation',
        '@variant:my-page',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/profile');
      const publicProfile = page.getByRole('link', {
        name: '公開プロフィールを開く',
      });
      const profileHref = (await publicProfile.getAttribute('href')) ?? '';
      expect(profileHref).toMatch(/^\/users\/@[a-zA-Z0-9_.]{2,32}$/);
      const profileUrl = new URL(profileHref, page.url());

      // PC=サイドメニュー / モバイル=ヘッダーのアバター
      const myPage = page
        .getByRole('link', { name: 'マイページ', exact: true })
        .filter({ visible: true });
      await expect(myPage).toHaveAttribute('href', profileUrl.pathname);
      await myPage.click();
      await expect(page).toHaveURL(profileUrl.href);
      await expect(myPage).toHaveAttribute('aria-current', 'page');
      await expect(
        page
          .getByRole('main')
          .getByText(profileHref.replace('/users/', ''), { exact: true }),
      ).toBeVisible();
    },
  );

  test(
    'ログインボタンの代わりにアバターが表示される',
    {
      tag: [
        '@case:legacy-auth-navigation-signed-in-controls',
        '@variant:without-login',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/scenarios');
      await page.waitForLoadState('domcontentloaded');
      // ログインボタンが非表示
      await expect(
        page.getByRole('button', { name: 'ログイン' }),
      ).not.toBeVisible();
      // PCのヘッダー右上またはモバイルのヘッダーにユーザー導線がある
      await expect(userControl(page)).toBeVisible();
    },
  );

  test(
    '認証済みでも募集を探す導線と既存の募集作成が使える',
    {
      tag: [
        '@case:redesign-auth-navigation',
        '@variant:recruitment-links',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/scenarios');
      const nav = page
        .getByRole('navigation')
        .getByRole('link', { name: '募集', exact: true })
        .filter({ visible: true });
      if (await nav.count()) {
        await nav.click();
      } else {
        await page.getByRole('button', { name: 'メニューを開く' }).click();
        const menu = page.getByRole('region', { name: 'クイック操作' });
        await expect(
          menu.getByRole('button', { name: 'セッション募集' }),
        ).toBeVisible();
        await menu.getByRole('button', { name: '募集を探す' }).click();
      }
      await expect(page).toHaveURL(/\/recruitments$/);
      await expect(
        page.getByRole('heading', { name: '募集', level: 1 }),
      ).toBeVisible();
    },
  );
});
