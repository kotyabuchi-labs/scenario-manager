import { fn } from 'storybook/test';

import { NotificationViewFilter } from './NotificationViewFilter';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Notifications/一覧/Components/NotificationViewFilter',
  component: NotificationViewFilter,
  args: { value: 'unread', onChange: fn() },
} satisfies Meta<typeof NotificationViewFilter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unread: Story = { name: '未読だけ' };

export const All: Story = { name: 'すべて', args: { value: 'all' } };
