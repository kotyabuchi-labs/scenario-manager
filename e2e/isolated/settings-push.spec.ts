import { expect, notificationInboxTest as test } from '../fixtures/test';
import { stubPushService } from '../helpers/pushService';
import { SettingsPage } from '../pages/settings-page';

test(
  'オンにしたブラウザだけが、アプリ設定を開き直してもオンのまま表示される',
  {
    tag: [
      '@case:settings-push-per-browser',
      '@variant:recipient',
      '@binding:main',
    ],
  },
  async ({ seedNotificationInbox, asActor }, testInfo) => {
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
      ],
    });
    /** 同じ利用者の、別々のブラウザでアプリ設定を開く。 */
    const openBrowser = async (name: string) => {
      const context = await asActor('applicant');
      await stubPushService(context, `${testInfo.testId}-${name}`);
      const settings = new SettingsPage(await context.newPage());
      await settings.goto();
      await expect(settings.pushControl).not.toHaveAttribute('data-readonly');
      return settings;
    };
    const first = await openBrowser('first');
    const second = await openBrowser('second');
    await expect(first.pushSwitch).not.toBeChecked();
    await expect(second.pushSwitch).not.toBeChecked();

    await test.step('片方でオンにして開き直すと、そのブラウザだけがオン', async () => {
      await first.pushLabel.click();
      await expect(first.pushStatus).toContainText('保存しました');
      await first.goto();
      await expect(first.pushControl).not.toHaveAttribute('data-readonly');
      await expect(first.pushSwitch).toBeChecked();
      await second.goto();
      await expect(second.pushControl).not.toHaveAttribute('data-readonly');
      await expect(second.pushSwitch).not.toBeChecked();
    });

    await test.step('両方をオンにしてから片方をオフにすると、もう片方はオンのまま', async () => {
      await second.pushLabel.click();
      await expect(second.pushStatus).toContainText('保存しました');
      await first.pushLabel.click();
      await expect(first.pushStatus).toContainText('保存しました');
      await first.goto();
      await expect(first.pushControl).not.toHaveAttribute('data-readonly');
      await expect(first.pushSwitch).not.toBeChecked();
      await second.goto();
      await expect(second.pushControl).not.toHaveAttribute('data-readonly');
      await expect(second.pushSwitch).toBeChecked();
    });
  },
);
