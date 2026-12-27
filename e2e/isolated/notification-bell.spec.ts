import { expect, notificationInboxTest as test } from '../fixtures/test';
import { NotificationBell } from '../pages/notification-bell';
import { DESKTOP_ONLY_TAG } from '../projectTags';

test(
  '画面を開いたあとに届いた通知は、別の画面へ移るとベルの未読の件数に出る',
  {
    tag: [
      '@case:notification-bell-count-on-navigation',
      '@variant:recipient',
      '@binding:main',
    ],
  },
  async ({ seedNotificationInbox, asActor }) => {
    const page = await (await asActor('applicant')).newPage();
    const header = new NotificationBell(page);

    // 最初の取得が終わってから通知を作る（取得が通知のあとに走ると、移る前に件数が出てしまう）
    await header.loadSummary(() => page.goto('/scenarios'));
    await expect(header.bell(0)).toBeVisible();

    await test.step('画面を開いたあとに自分あての通知が届く', async () => {
      await seedNotificationInbox({
        notifications: [
          { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 0 },
        ],
      });
      // 画面を移るまでは取り直さない
      await expect(header.bell(0)).toBeVisible();
    });

    await test.step('別の画面へ移ると未読の件数が出る', async () => {
      await header.moveTo('セッション');
      await expect(page).toHaveURL((url) => url.pathname === '/sessions');
      await expect(header.bell(1)).toBeVisible();
    });
  },
);

test(
  'パネルの「すべて既読にする」は、再読み込みのあとも既読のまま',
  {
    tag: [
      '@case:notification-bell-mark-all-read-persists',
      '@variant:recipient',
      '@binding:main',
      // パネルは PC の幅だけで出す（スマホのベルは通知の画面へ移る）
      DESKTOP_ONLY_TAG,
    ],
  },
  async ({ seedNotificationInbox, asActor }) => {
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
        { type: 'DATE_CONFIRMED', isRead: false, minutesAgo: 10 },
        { type: 'FEEDBACK_STATUS_CHANGED', isRead: false, minutesAgo: 15 },
      ],
    });
    const page = await (await asActor('applicant')).newPage();
    const header = new NotificationBell(page);

    await header.loadSummary(() => page.goto('/scenarios'));
    await header.bell(3).click();
    await expect(header.panel).toBeVisible();
    await header.panel
      .getByRole('button', { name: 'すべて既読にする' })
      .click();
    await expect(header.bell(0)).toBeVisible();

    await test.step('再読み込みしても既読のまま', async () => {
      await header.loadSummary(() => page.reload());
      await expect(header.bell(0)).toBeVisible();
      await header.bell(0).click();
      await expect(
        header.panel.getByText('未読 0件', { exact: true }),
      ).toBeVisible();
      await expect(
        header.panel.getByRole('listitem').filter({ hasText: /未読$/ }),
      ).toHaveCount(0);
      await expect(header.panel.getByRole('listitem')).toHaveCount(3);
    });
  },
);

test(
  '通知が6件以上あると、パネルには新しい順に5件だけが並ぶ',
  {
    tag: [
      '@case:notification-bell-panel-latest-five',
      '@variant:recipient',
      '@binding:main',
      DESKTOP_ONLY_TAG,
    ],
  },
  async ({ seedNotificationInbox, asActor }) => {
    // 作った順のままでは新しい順にならないように並べる
    await seedNotificationInbox({
      notifications: [
        { type: 'SESSION_CANCELLED', isRead: false, minutesAgo: 60 },
        { type: 'DATE_CONFIRMED', isRead: false, minutesAgo: 10 },
        { type: 'PARTICIPANT_ADDED', isRead: true, minutesAgo: 40 },
        { type: 'APPLICATION_RECEIVED', isRead: false, minutesAgo: 20 },
        { type: 'CHARACTER_SHEET_REQUESTED', isRead: true, minutesAgo: 30 },
        { type: 'PARTICIPANT_WITHDRAWN', isRead: false, minutesAgo: 50 },
      ],
    });
    const page = await (await asActor('applicant')).newPage();
    const header = new NotificationBell(page);

    await header.loadSummary(() => page.goto('/scenarios'));
    await header.bell(4).click();

    const rows = header.panel.getByRole('listitem');
    await expect(rows).toHaveCount(5);
    await expect(rows).toContainText([
      '日程が決まりました',
      '参加を申請しました',
      'キャラシを登録してください',
      '参加者に追加されました',
      '辞退しました',
    ]);
  },
);
