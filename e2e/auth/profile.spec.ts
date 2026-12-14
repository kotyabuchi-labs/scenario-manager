import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { ProfilePage } from '../pages/profile-page';

/**
 * プロフィール設定のE2Eテスト（認証必須）
 */
test.describe('プロフィール設定', () => {
  let profilePage: ProfilePage;

  test.beforeEach(async ({ page }) => {
    profilePage = new ProfilePage(page);
    await profilePage.goto();
  });

  test('プロフィール設定ページが表示される', async ({ page }) => {
    await expect(page).toHaveTitle(/プロフィール設定/);
  });

  test('フォームフィールドが表示される', async () => {
    await expect(profilePage.userNameInput).toBeVisible();
    await expect(profilePage.nicknameInput).toBeVisible();
    await expect(profilePage.bioTextarea).toBeVisible();
  });

  test('現在のプロフィール情報がプリセットされている', async () => {
    // ユーザーIDと表示名には値がプリセットされている
    await expect(profilePage.userNameInput).not.toHaveValue('');
    await expect(profilePage.nicknameInput).not.toHaveValue('');
  });

  test(
    '「公開プロフィールを見る」リンクが存在する',
    {
      tag: [
        '@case:legacy-profile-public-link',
        '@variant:visible',
        '@binding:main',
      ],
    },
    async () => {
      await expect(profilePage.publicProfileLink).toBeVisible();
      await expect(profilePage.publicProfileLink).toHaveAttribute(
        'href',
        /^\/users\/[^/?#]+$/,
      );
    },
  );

  test(
    '公開プロフィールに遷移できる',
    {
      tag: [
        '@case:legacy-profile-public-link',
        '@variant:navigate',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const link = profilePage.publicProfileLink;
      await expect(link).toHaveAttribute('href', /^\/users\/[^/?#]+$/);
      const href = await link.getAttribute('href');
      if (!href) throw new Error('公開プロフィールのリンク先がありません');
      const expectedUrl = new URL(href, page.url()).href;
      await link.click();
      await expect(page).toHaveURL(expectedUrl);
      await expect(
        page.getByRole('heading', { level: 1 }).first(),
      ).toBeVisible();
      // 本人に表示される編集導線で、公開プロフィールの到達先を確認する。
      await expect(
        page.getByRole('link', { name: 'プロフィールを編集', exact: true }),
      ).toHaveAttribute('href', '/profile');
    },
  );

  test('アクセシビリティ違反がない', async ({ page }) => {
    const results = await new AxeBuilder({ page })
      .include('header')
      .include('main')
      .disableRules(['color-contrast'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
