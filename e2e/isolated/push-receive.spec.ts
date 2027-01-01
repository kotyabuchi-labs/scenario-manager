import { expect, notificationInboxTest as test } from '../fixtures/test';
import { installPushReceiver } from '../helpers/pushDelivery';
import { NotificationBell } from '../pages/notification-bell';
import { NotificationsPage } from '../pages/notifications-page';

// 画面を出さない既定の Chromium は OS の通知を許可しない。通常の Chromium を画面を出さずに使う
test.use({ channel: 'chromium' });

/** ヘッダーの無い、このサイトの画面。見ていても、件数では知らせられない */
const PAGE_WITHOUT_HEADER = '/icons/icon-192.png';
const TEXT = {
  title: '参加承認',
  body: '「深海卓」への参加が承認されました',
} as const;

test(
  '届いた通知がファビコンの絵で出て、そこから開くと対象の画面へ移り、既読になる',
  {
    tag: ['@case:push-receive-open', '@variant:recipient', '@binding:main'],
  },
  async ({ seedNotificationInbox, asActor }) => {
    const context = await asActor('applicant');
    await context.grantPermissions(['notifications']);
    const { sessionId, notifications } = await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 0 },
      ],
    });
    const page = await context.newPage();
    await page.goto(PAGE_WITHOUT_HEADER);
    const receiver = await installPushReceiver(page);
    const path = `/notifications/${notifications[0]?.id}/open`;

    await test.step('OS の通知が、ホーム画面のアプリと同じ絵で出る', async () => {
      await receiver.deliver({ ...TEXT, path });
      await expect
        .poll(receiver.shown)
        .toEqual([{ ...TEXT, icon: '/icons/icon-192.png', path }]);
      const manifest = await page.request.get('/manifest.webmanifest');
      expect((await manifest.json()).icons).toContainEqual(
        expect.objectContaining({ src: '/icons/icon-192.png' }),
      );
    });

    await test.step('通知の先を開くと、セッション詳細へ移る', async () => {
      await page.goto(path);
      await expect(page).toHaveURL(
        (url) => url.pathname === `/sessions/${sessionId}`,
      );
    });

    await test.step('通知の画面では既読になっている', async () => {
      const list = new NotificationsPage(page);
      await list.goto('all');
      await expect(list.rows).toHaveCount(1);
      await expect(list.unreadRows).toHaveCount(0);
    });
  },
);

test(
  '画面を見ている間に届いた通知は、ヘッダーの件数にだけ出る',
  {
    tag: [
      '@case:push-receive-while-viewing',
      '@variant:recipient',
      '@binding:main',
    ],
  },
  async ({ seedNotificationInbox, asActor }) => {
    const context = await asActor('applicant');
    await context.grantPermissions(['notifications']);
    const page = await context.newPage();
    const header = new NotificationBell(page);
    await header.loadSummary(() => page.goto('/scenarios'));
    await expect(header.bell(0)).toBeVisible();
    const receiver = await installPushReceiver(page);

    await test.step('画面を移らなくても、未読の件数が増える', async () => {
      await seedNotificationInbox({
        notifications: [
          { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 0 },
        ],
      });
      await expect(header.bell(0)).toBeVisible();
      await receiver.deliver({ ...TEXT, path: '/notifications' });
      await expect(header.bell(1)).toBeVisible();
    });

    await test.step('OS の通知は、画面を離れてから届いた分だけが出る', async () => {
      await page.goto(PAGE_WITHOUT_HEADER);
      const later = { title: '日程確定', body: '離れたあとの通知' };
      await receiver.deliver({ ...later, path: '/notifications' });
      await expect
        .poll(receiver.shown)
        .toEqual([expect.objectContaining(later)]);
    });
  },
);
