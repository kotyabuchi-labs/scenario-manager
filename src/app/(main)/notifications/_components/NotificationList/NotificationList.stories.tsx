import { fn } from 'storybook/test';

import {
  groupedNotifications,
  manyNotifications,
  notificationNow,
} from '../../__mocks__/notificationMocks';
import { NotificationList } from './NotificationList';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Notifications/一覧/Components/NotificationList',
  component: NotificationList,
  parameters: {
    layout: 'padded',
    nextjs: { appDirectory: true },
  },
  args: {
    onOpen: fn(),
    notifications: groupedNotifications,
    now: notificationNow,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NotificationList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Grouped: Story = { name: '日ごとのまとまり' };

export const Many: Story = {
  name: '31件（もっと見る）',
  args: { notifications: manyNotifications },
};
