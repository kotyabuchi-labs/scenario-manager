import { expect, notificationInboxTest as test } from '../fixtures/test';
import { ProfilePage } from '../pages/profile-page';
import { DESKTOP_ONLY_TAG } from '../projectTags';

import type { Page } from '@playwright/test';

/** ログアウトすると、トップへ移り、ヘッダーにログインの入口が出る。 */
const expectLoggedOut = async (page: Page) => {
  await expect(page).toHaveURL('/');
  await expect(
    page
      .getByRole('banner')
      .getByRole('button', { name: 'ログイン' })
      .filter({ visible: true }),
  ).toBeVisible();
};

test(
  'プロフィール設定からログアウトすると、トップへ移り、ログインの入口が出る',
  {
    tag: ['@case:profile-logout', '@variant:recipient', '@binding:main'],
  },
  async ({ seedNotificationInbox, asActor }) => {
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
      ],
    });
    const page = await (await asActor('applicant')).newPage();
    const profile = new ProfilePage(page);
    await profile.goto();
    await expect(profile.nicknameInput).not.toHaveValue('');

    await profile.logoutButton.click();

    await expectLoggedOut(page);

    // 認証も消えているので、開き直してもログインの案内になる。
    // 同じ文言が画面の中にもあるので、自動で開く案内のダイアログの中で確かめる
    await profile.goto();
    await expect(
      page
        .getByRole('dialog', { name: 'ログイン / 新規登録', exact: true })
        .getByText('プロフィールを編集するにはログインが必要です', {
          exact: true,
        }),
    ).toBeVisible();
  },
);

test(
  'PC のヘッダーのユーザーメニューからログアウトすると、トップへ移り、ログインの入口が出る',
  {
    tag: [
      '@case:header-logout',
      '@variant:recipient',
      '@binding:main',
      DESKTOP_ONLY_TAG,
    ],
  },
  async ({ seedNotificationInbox, asActor }) => {
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
      ],
    });
    const page = await (await asActor('applicant')).newPage();
    await page.goto('/scenarios');

    await page.getByRole('button', { name: /^ユーザーメニュー/ }).click();
    await page.getByRole('menuitem', { name: 'ログアウト' }).click();

    await expectLoggedOut(page);
  },
);
