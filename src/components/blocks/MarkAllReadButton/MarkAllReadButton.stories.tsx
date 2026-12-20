import { fn } from 'storybook/test';

import { MarkAllReadButton } from './MarkAllReadButton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/MarkAllReadButton',
  component: MarkAllReadButton,
  args: { hasUnread: true, onClick: fn() },
  tags: ['autodocs'],
} satisfies Meta<typeof MarkAllReadButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NoUnread: Story = {
  name: '未読なし',
  args: { hasUnread: false },
};
