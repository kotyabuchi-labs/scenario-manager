import {
  failNotificationSummary,
  RefetchNotificationSummary,
} from '@storybook-mocks/notificationSummary';

import { NotificationBellLink } from './NotificationBellLink';

import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';

import type { Meta, StoryObj } from '@storybook/react';
import type { NotificationSummary } from '@/app/(main)/notifications/interface';

const summaryData = (summary: NotificationSummary) => [
  [notificationKeys.summary, summary] as const,
];

// スマホのヘッダーのベル。押すとパネルを開かず通知の画面に移る
const meta = {
  title: 'Blocks/NotificationBellLink',
  component: NotificationBellLink,
  parameters: {
    layout: 'padded',
    nextjs: { appDirectory: true, navigation: { pathname: '/scenarios' } },
    queryData: summaryData({ unreadCount: 3, latest: [] }),
  },
} satisfies Meta<typeof NotificationBellLink>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 未読が3件。 */
export const Unread: Story = { name: '未読3件' };

/** 未読が無い。バッジを出さない。 */
export const NoUnread: Story = {
  name: '未読なし',
  parameters: { queryData: summaryData({ unreadCount: 0, latest: [] }) },
};

/** 最初の取得に失敗した。件数を出さず、確認できていない印を付ける。 */
export const InitialLoadFailed: Story = {
  name: '最初の取得に失敗',
  parameters: { queryData: [] },
  beforeEach: failNotificationSummary,
};

/** 取り直しに失敗した。前の件数を残し、確認できていない印を付ける。 */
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
