import { expect, notificationInboxTest as test } from '../fixtures/test';
import { SettingsPage } from '../pages/settings-page';

test(
  'Discord DM通知を切り替えたあとアプリ設定を開き直しても、最後に保存した状態を示す',
  {
    tag: ['@case:settings-dm-persists', '@variant:recipient', '@binding:main'],
  },
  async ({ seedNotificationInbox, asActor }) => {
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
      ],
    });
    const page = await (await asActor('applicant')).newPage();
    const settings = new SettingsPage(page);

    await settings.goto();
    await expect(settings.discordDmSwitch).not.toBeChecked();

    await test.step('オンにして開き直すと、オンのまま', async () => {
      await settings.discordDmLabel.click();
      await expect(settings.discordDmStatus).toContainText('保存しました');
      await settings.goto();
      await expect(settings.discordDmSwitch).toBeChecked();
    });

    await test.step('種類をオフにして開き直すと、その種類だけがオフのまま', async () => {
      await expect(
        settings.discordDmKind('セッションの開始 前日'),
      ).toBeChecked();
      await settings.discordDm.getByText('前日', { exact: true }).click();
      await expect(settings.discordDmStatus).toContainText('保存しました');
      await settings.goto();
      await expect(
        settings.discordDmKind('セッションの開始 前日'),
      ).not.toBeChecked();
      await expect(
        settings.discordDmKind('セッションの開始 1時間前'),
      ).toBeChecked();

      await settings.discordDm.getByText('前日', { exact: true }).click();
      await expect(settings.discordDmStatus).toContainText('保存しました');
      await settings.goto();
      await expect(
        settings.discordDmKind('セッションの開始 前日'),
      ).toBeChecked();
    });

    await test.step('オフにして開き直すと、オフのまま', async () => {
      await settings.discordDmLabel.click();
      await expect(settings.discordDmStatus).toContainText('保存しました');
      await settings.goto();
      await expect(settings.discordDmSwitch).not.toBeChecked();
    });
  },
);
