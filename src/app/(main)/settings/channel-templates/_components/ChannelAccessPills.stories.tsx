import { ChannelAccessPills } from './ChannelAccessPills';

import type { Meta, StoryObj } from '@storybook/react';
import type { TemplateChannel } from '@/lib/channelTemplates/schema';

const channel: TemplateChannel = {
  name: '情報',
  kind: 'text',
  isPerPlayer: false,
  playerAccess: 'read',
  spectatorAccess: 'write',
  target: 'all',
  slots: [],
};

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelAccessPills',
  component: ChannelAccessPills,
  args: { channel: channel },
} satisfies Meta<typeof ChannelAccessPills>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const PerPlayer: Story = {
  name: 'PLの数だけ作る',
  args: { channel: { ...channel, isPerPlayer: true } },
};
