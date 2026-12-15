import { expect, notificationInboxTest as test } from '../fixtures/test';
import { NotificationsPage } from '../pages/notifications-page';

test(
  '通知の行を押して移ったあと、通知の画面を開き直しても既読のまま',
  {
    tag: [
      '@case:notifications-open-marks-read-persists',
      '@variant:recipient',
      '@binding:main',
    ],
  },
  async ({ seedNotificationInbox, asActor }) => {
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
      ],
    });
    const page = await (await asActor('applicant')).newPage();
    const notifications = new NotificationsPage(page);

    await notifications.goto('all');
    await expect(notifications.heading).toBeVisible();
    await expect(notifications.rows).toHaveCount(1);
    await expect(notifications.unreadRows).toHaveCount(1);
    await expect(notifications.unreadCount(1)).toBeVisible();

    await test.step('行を押して通知の画面から移る', async () => {
      await notifications.rows.first().getByRole('link').click();
      await expect(page).not.toHaveURL(
        (url) => url.pathname === '/notifications',
      );
    });

    await test.step('通知の画面を開き直すと既読のまま', async () => {
      await notifications.goto('all');
      await expect(notifications.rows).toHaveCount(1);
      await expect(notifications.unreadRows).toHaveCount(0);
      await expect(notifications.unreadCount(0)).toBeVisible();
    });
  },
);
