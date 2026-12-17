import { fn } from 'storybook/test';

import { NotificationsEmpty } from './NotificationsEmpty';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Notifications/一覧/Components/NotificationsEmpty',
  component: NotificationsEmpty,
  args: { view: 'unread', onShowAll: fn() },
} satisfies Meta<typeof NotificationsEmpty>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoUnread: Story = { name: '未読なし' };

export const NoNotifications: Story = {
  name: '通知なし',
  args: { view: 'all' },
};
