import { notificationExamples } from '../../__mocks__/notificationMocks';
import { NotificationCategories } from './NotificationCategories';

import { NotificationTypes } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Notifications/一覧/Components/NotificationCategories',
  component: NotificationCategories,
  parameters: { layout: 'padded' },
  args: { notifications: Object.values(notificationExamples) },
  tags: ['autodocs'],
} satisfies Meta<typeof NotificationCategories>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const SessionOnly: Story = {
  name: 'セッションだけ',
  args: {
    notifications: Object.values(notificationExamples).filter(
      ({ type }) => NotificationTypes[type].category === 'session',
    ),
  },
};

export const NoNotifications: Story = {
  name: '通知0件',
  args: { notifications: [] },
};
