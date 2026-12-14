import { expect, test } from '@playwright/test';

import { ProfilePage } from '../pages/profile-page';

/**
 * プロフィール編集のE2Eテスト（認証必須・DB書き込みあり）
 *
 * テストユーザーのユーザーIDが日本語（Zodスキーマの英数字制約に違反）の場合、
 * 有効な値に一時修正してから送信する。
 */
test.describe('プロフィール編集', () => {
  test.describe.configure({ mode: 'serial' });

  let profilePage: ProfilePage;

  test.beforeEach(async ({ page }) => {
    profilePage = new ProfilePage(page);
    await profilePage.goto();
    // フォームのハイドレーション完了を待つ
    await expect(profilePage.nicknameInput).not.toHaveValue('');
  });

  test(
    '表示名を変更して送信すると成功メッセージが表示される',
    {
      tag: [
        '@case:redesign-auth-profile-edit',
        '@variant:display-name',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      // 元の値を保存
      const originalUserName = await profilePage.userNameInput.inputValue();
      const originalNickname = await profilePage.nicknameInput.inputValue();

      // ユーザーIDが英数字のみでない場合、有効な値に修正
      const isValidUserName = /^[a-zA-Z0-9_]{3,30}$/.test(originalUserName);
      if (!isValidUserName) {
        await profilePage.userNameInput.clear();
        await profilePage.userNameInput.fill('e2e_test_user');
      }

      // 送信の応答を待つ。成功のメッセージは前の送信の分が残ることがあるため、文言だけでは区別できない。
      const submitAndWait = async () => {
        await Promise.all([
          page.waitForResponse(
            (response) =>
              response.request().method() === 'POST' &&
              new URL(response.url()).pathname === '/profile',
          ),
          profilePage.submitButton.click(),
        ]);
      };

      const tempNickname = `${originalNickname}_E2E`;
      try {
        // 表示名を一時変更して送信
        await profilePage.nicknameInput.clear();
        await profilePage.nicknameInput.fill(tempNickname);
        await submitAndWait();
        await expect(
          page.getByText('プロフィールを更新しました'),
        ).toBeVisible();
      } finally {
        // 失敗しても共有の DB に変更を残さないよう、元の表示名に必ず戻す（ユーザーIDは有効な値のまま）。
        await profilePage.nicknameInput.clear();
        await profilePage.nicknameInput.fill(originalNickname);
        await submitAndWait();
      }
      await expect(profilePage.nicknameInput).toHaveValue(originalNickname);
    },
  );

  test(
    'ユーザーIDを空にするとバリデーションエラーになり更新できない',
    {
      tag: [
        '@case:redesign-auth-profile-edit',
        '@variant:empty-user-id',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await profilePage.userNameInput.clear();
      await expect(profilePage.submitButton).toHaveAttribute(
        'aria-disabled',
        'true',
      );

      await expect(
        page.getByText('ユーザーIDは3文字以上で入力してください'),
      ).toBeVisible();
    },
  );
});
