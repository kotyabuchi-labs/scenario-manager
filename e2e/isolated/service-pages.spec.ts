import { expect, notificationInboxTest as test } from '../fixtures/test';

test(
  'サービス紹介を開くと、ログインしている人の外枠が出て、ほかの画面へ移って戻れる',
  {
    tag: ['@case:service-pages-viewer', '@variant:recipient', '@binding:main'],
  },
  async ({ seedNotificationInbox, asActor }) => {
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
      ],
    });
    const page = await (await asActor('applicant')).newPage();
    const heading = (name: string) =>
      page.getByRole('heading', { level: 1, name, exact: true });
    await page.goto('/about');

    // PC=サイドメニュー / モバイル=ヘッダーのアバター
    await expect(
      page
        .getByRole('link', { name: 'マイページ', exact: true })
        .filter({ visible: true }),
    ).toHaveAttribute('href', /^\/users\/@/);

    await page.getByRole('link', { name: '利用規約を見る' }).click();
    await expect(page).toHaveURL('/terms');
    await expect(heading('利用規約')).toBeVisible();
    await expect(page).toHaveTitle(/利用規約/);

    await page
      .getByRole('navigation')
      .getByRole('link', { name: 'シナリオ', exact: true })
      .filter({ visible: true })
      .click();
    await expect(page).toHaveURL('/scenarios');

    await page.goBack();
    await expect(heading('利用規約')).toBeVisible();
  },
);
