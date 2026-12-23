import {
  failNotificationSummary,
  RefetchNotificationSummary,
} from '@storybook-mocks/notificationSummary';
import { mocked } from 'storybook/test';

import { NotificationBell } from './NotificationBell';

import { notificationExamples } from '@/app/(main)/notifications/__mocks__/notificationMocks';
import { markAllNotificationsReadAction } from '@/app/(main)/notifications/actions';
import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type {
  NotificationItem,
  NotificationSummary,
} from '@/app/(main)/notifications/interface';

// 新しい順の5件（未読3件・既読2件）。モックの「最近の通知」に合わせる
const at = (
  example: NotificationItem,
  index: number,
  createdAt: string,
  isRead: boolean,
): NotificationItem => ({
  ...example,
  notification_id: `00000000-0000-4000-8000-00000000010${index}`,
  created_at: createdAt,
  is_read: isRead,
});

const latest = [
  at(
    notificationExamples.applicationReceived,
    1,
    '2026-12-14T01:24:00Z',
    false,
  ),
  at(
    notificationExamples.feedbackStatusChanged,
    2,
    '2026-12-14T00:02:00Z',
    false,
  ),
  at(
    notificationExamples.scheduleRequestedOnApproval,
    3,
    '2026-12-13T12:40:00Z',
    false,
  ),
  at(notificationExamples.feedbackComment, 4, '2026-12-13T09:15:00Z', true),
  at(notificationExamples.dateConfirmed, 5, '2026-11-30T03:00:00Z', true),
];

const summaryData = (summary: NotificationSummary) => [
  [notificationKeys.summary, summary] as const,
];

const meta = {
  title: 'Blocks/NotificationBell',
  component: NotificationBell,
  parameters: {
    layout: 'padded',
    nextjs: { appDirectory: true, navigation: { pathname: '/scenarios' } },
    queryData: summaryData({ unreadCount: 3, latest }),
  },
  decorators: [
    (Story) => (
      // パネルはボタンの右端にそろえて下に開くので、右に寄せて置く
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <SystemMessage />
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof NotificationBell>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 未読が3件。押すと新しい5件のパネルが開く。 */
export const Unread: Story = { name: '未読3件' };

/** 未読が無い。バッジを出さない。 */
export const NoUnread: Story = {
  name: '未読なし',
  parameters: {
    queryData: summaryData({
      unreadCount: 0,
      latest: latest.map((n) => ({ ...n, is_read: true })),
    }),
  },
};

/** 未読が99件を超える。バッジは「99+」。 */
export const ManyUnread: Story = {
  name: '未読120件',
  parameters: { queryData: summaryData({ unreadCount: 120, latest }) },
};

/** 「すべて既読にする」が失敗する。未読とバッジを戻し、画面の上部で知らせる。 */
export const MarkAllReadFailed: Story = {
  name: 'すべて既読にできない',
  beforeEach: () => {
    mocked(markAllNotificationsReadAction).mockResolvedValue(
      err({ message: '通知を既読にできませんでした' }),
    );
  },
};

/** 最初の取得に失敗した。件数を出さず、確認できていない印を付ける。 */
export const InitialLoadFailed: Story = {
  name: '最初の取得に失敗',
  parameters: { queryData: [] },
  beforeEach: failNotificationSummary,
};

/** 取り直しに失敗した。前の件数と通知を残し、確認できていない印を付ける。 */
export const RefreshFailed: Story = {
  name: '取り直しに失敗',
  beforeEach: failNotificationSummary,
  decorators: [
    (Story) => (
      <RefetchNotificationSummary>
        <Story />
      </RefetchNotificationSummary>
    ),
  ],
};
