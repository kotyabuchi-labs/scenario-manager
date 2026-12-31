import { fn } from 'storybook/test';

import { notificationExamples } from '../../__mocks__/notificationMocks';
import { NotificationCategoryChecks } from './NotificationCategoryChecks';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Notifications/一覧/Components/NotificationCategoryChecks',
  component: NotificationCategoryChecks,
  parameters: { layout: 'padded' },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
  args: {
    notifications: Object.values(notificationExamples),
    selected: 'all',
    onSelect: fn(),
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NotificationCategoryChecks>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定（すべて選択）' };

export const SessionOnly: Story = {
  name: 'セッションだけ',
  args: { selected: 'session' },
};

export const NoneSelected: Story = {
  name: '1つも選んでいない',
  args: { selected: 'none' },
};
