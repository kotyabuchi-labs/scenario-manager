import { expect, notificationInboxTest as test } from '../fixtures/test';
import { ProfilePage } from '../pages/profile-page';

test(
  'Discord DM通知を切り替えたあとプロフィール設定を開き直しても、最後に保存した状態を示す',
  {
    tag: ['@case:profile-dm-persists', '@variant:recipient', '@binding:main'],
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
    await expect(profile.discordDmSwitch).not.toBeChecked();

    await test.step('オンにして開き直すと、オンのまま', async () => {
      await profile.discordDmLabel.click();
      await expect(profile.discordDmStatus).toContainText('オンにしました');
      await profile.goto();
      await expect(profile.discordDmSwitch).toBeChecked();
    });

    await test.step('オフにして開き直すと、オフのまま', async () => {
      await profile.discordDmLabel.click();
      await expect(profile.discordDmStatus).toContainText('オフにしました');
      await profile.goto();
      await expect(profile.discordDmSwitch).not.toBeChecked();
    });
  },
);
