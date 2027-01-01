import { ChannelStateBadge } from './ChannelStateBadge';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ChannelStateBadge',
  component: ChannelStateBadge,
  args: { isDeleting: false, isDeletionFailed: false, channelCount: 9 },
} satisfies Meta<typeof ChannelStateBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Created: Story = { name: '作成済み' };

export const Deleting: Story = {
  name: '削除中',
  args: { isDeleting: true },
};

export const Remaining: Story = {
  name: '一部が残った',
  args: { isDeletionFailed: true, channelCount: 3 },
};

export const CategoryRemained: Story = {
  name: 'カテゴリだけが残った',
  args: { isDeletionFailed: true, channelCount: 0 },
};
