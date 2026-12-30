import { expect, notificationInboxTest as test } from '../fixtures/test';
import { ProfilePage } from '../pages/profile-page';
import { UserPage } from '../pages/user-page';

test(
  'ユーザーIDを変えると、リンクと新しい URL で自分のページが開き、古い URL は見つからない画面になる',
  {
    tag: ['@case:user-page-renamed-url', '@variant:recipient', '@binding:main'],
  },
  async ({ seedNotificationInbox, asActor, actors }) => {
    // 通知は使わないが、この fixture の照合が、受け手あての通知が1件以上あることを求める
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: true, minutesAgo: 5 },
      ],
    });
    const { appUserId } = actors.applicant.identity;
    const page = await (await asActor('applicant')).newPage();
    const profile = new ProfilePage(page);
    const userPage = new UserPage(page);
    const handle = (userName: string) =>
      page.getByRole('main').getByText(`@${userName}`, { exact: true });

    /** 入力欄に保存済みの値が入るまで待つ。その前に入力すると、画面の準備ができたときに消える */
    const openProfile = async () => {
      await profile.goto();
      await expect(profile.userNameInput).not.toHaveValue('');
    };

    await openProfile();
    const oldName = await profile.userNameInput.inputValue();
    const newName = `new.${appUserId.toLowerCase()}`;

    await test.step('ユーザーIDの URL で、自分のページが開く', async () => {
      await userPage.goto(`@${oldName}`);
      await expect(handle(oldName)).toBeVisible();
    });

    await test.step('ユーザーIDを変えると、再読み込みしなくても、リンク先が新しい URL になる', async () => {
      await openProfile();
      await profile.userNameInput.fill(newName);
      // 入力しただけでは、まだ開けない URL へのリンクにしない
      await expect(profile.publicProfileLink).toHaveAttribute(
        'href',
        `/users/@${oldName}`,
      );
      await profile.submitButton.click();
      await expect(profile.publicProfileLink).toHaveAttribute(
        'href',
        `/users/@${newName}`,
      );

      // PC=サイドメニュー / モバイル=ヘッダーのアバター
      const myPage = page
        .getByRole('link', { name: 'マイページ', exact: true })
        .filter({ visible: true });
      await expect(myPage).toHaveAttribute('href', `/users/@${newName}`);
      await myPage.click();
      await expect(page).toHaveURL(`/users/@${newName}`);
      await expect(handle(newName)).toBeVisible();
    });

    await test.step('古いユーザーIDの URL は、新しい URL へ移らず、見つからない画面になる', async () => {
      await userPage.goto(`@${oldName}`);
      await expect(page).toHaveTitle('ユーザーが見つかりません');
      await expect(
        page.getByText('This page could not be found.', { exact: true }),
      ).toBeVisible();
      await expect(page).toHaveURL(`/users/@${oldName}`);
    });

    await test.step('内部の ID の URL は、ユーザーIDを変えたあとも開ける', async () => {
      await userPage.goto(appUserId);
      await expect(handle(newName)).toBeVisible();
    });
  },
);
