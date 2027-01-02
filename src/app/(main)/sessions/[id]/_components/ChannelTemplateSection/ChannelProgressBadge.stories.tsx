import { ChannelProgressBadge } from './ChannelProgressBadge';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ChannelProgressBadge',
  component: ChannelProgressBadge,
} satisfies Meta<typeof ChannelProgressBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Creating: Story = {
  name: '作成中',
  args: { children: '作成中' },
};

export const Deleting: Story = {
  name: '削除中',
  args: { children: '削除中' },
};
