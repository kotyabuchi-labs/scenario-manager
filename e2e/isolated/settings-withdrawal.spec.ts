import { expect, notificationInboxTest as test } from '../fixtures/test';
import { SettingsPage } from '../pages/settings-page';
import { UserPage } from '../pages/user-page';

import type { Page } from '@playwright/test';

const loginButton = (page: Page) =>
  page
    .getByRole('banner')
    .getByRole('button', { name: 'ログイン' })
    .filter({ visible: true });

test(
  '退会すると、ログアウトしてトップへ移り、ほかのブラウザーも未ログインになり、利用者のページは見つからない画面になる',
  {
    tag: ['@case:settings-withdrawal', '@variant:recipient', '@binding:main'],
  },
  async ({ seedNotificationInbox, asActor }) => {
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
      ],
    });
    const page = await (await asActor('applicant')).newPage();
    const other = await (await asActor('applicant')).newPage();
    const settings = new SettingsPage(page);
    const otherSettings = new SettingsPage(other);
    await otherSettings.goto();
    await expect(otherSettings.logoutButton).toBeVisible();
    // PC=サイドメニュー / モバイル=ヘッダーのアバター
    const userPath = await other
      .getByRole('link', { name: 'マイページ', exact: true })
      .filter({ visible: true })
      .getAttribute('href');
    const userName = userPath?.replace('/users/@', '') ?? '';
    expect(userPath).toBe(`/users/@${userName}`);
    const userPage = new UserPage(other);
    await userPage.goto(userName);
    await expect(
      other.getByRole('main').getByText(`@${userName}`, { exact: true }),
    ).toBeVisible();

    await test.step('退会すると、ログアウトした状態でトップへ移り、退会したと知らせる', async () => {
      await settings.goto();
      await settings.withdrawButton.click();
      await settings.withdrawField.fill('退会する');
      await settings.withdrawDialog
        .getByRole('button', { name: '退会する' })
        .click();

      await expect(page).toHaveURL('/');
      await expect(
        page.getByText('退会しました', { exact: true }),
      ).toBeVisible();
      await expect(loginButton(page)).toBeVisible();
    });

    await test.step('ログインしたままだったブラウザーも未ログインになり、初回の登録は出ない', async () => {
      await other.goto('/scenarios');
      await expect(loginButton(other)).toBeVisible();
      await expect(other.getByRole('dialog')).toHaveCount(0);
    });

    await test.step('利用者のページは、存在しない利用者と同じ「見つからない」画面になる', async () => {
      for (const name of [userName, 'nobody.at.all']) {
        await userPage.goto(name);
        await expect(other).toHaveTitle('ユーザーが見つかりません');
        await expect(
          other.getByText('This page could not be found.', { exact: true }),
        ).toBeVisible();
      }
    });
  },
);
