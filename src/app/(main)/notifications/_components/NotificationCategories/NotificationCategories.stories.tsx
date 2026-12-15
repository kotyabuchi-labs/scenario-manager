import { fn } from 'storybook/test';

import { notificationExamples } from '../../__mocks__/notificationMocks';
import { NotificationCategories } from './NotificationCategories';

import { NotificationTypes } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Notifications/一覧/Components/NotificationCategories',
  component: NotificationCategories,
  parameters: { layout: 'padded' },
  args: {
    notifications: Object.values(notificationExamples),
    selected: 'all',
    onSelect: fn(),
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NotificationCategories>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const SessionOnly: Story = {
  name: 'セッションだけ',
  // 種類の数え方を確かめるため、セッションの通知だけを渡して「セッション」を選んだ状態にする
  args: {
    notifications: Object.values(notificationExamples).filter(
      ({ type }) => NotificationTypes[type].category === 'session',
    ),
    selected: 'session',
  },
};

export const NoNotifications: Story = {
  name: '通知0件',
  args: { notifications: [] },
};
