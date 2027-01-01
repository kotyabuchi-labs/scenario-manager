import { fn } from 'storybook/test';

import { ChannelAccessField } from './ChannelAccessField';

import type { Meta, StoryObj } from '@storybook/react';

const channel = {
  isPerPlayer: false,
  playerAccess: 'write',
  spectatorAccess: 'read',
  target: 'all',
  slots: [],
} as const;

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelAccessField',
  component: ChannelAccessField,
  args: {
    channel: { ...channel, slots: [] },
    slotsError: undefined,
    isSheet: false,
    onChange: fn(),
  },
} satisfies Meta<typeof ChannelAccessField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const PerPlayer: Story = {
  name: 'PLの数だけ作る',
  args: { channel: { ...channel, isPerPlayer: true, slots: [] } },
};
export const PlayersHidden: Story = {
  name: '観戦者だけに見せる',
  args: { channel: { ...channel, playerAccess: 'hidden', slots: [] } },
};
export const KeeperOnly: Story = {
  name: 'GMのみ',
  args: {
    channel: {
      ...channel,
      playerAccess: 'hidden',
      spectatorAccess: 'hidden',
      slots: [],
    },
  },
};
export const Mobile: Story = {
  name: 'スマホ',
  args: { isSheet: true },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
