import { fn } from 'storybook/test';

import { SessionVisibilitySwitch } from './SessionVisibilitySwitch';

import { SessionVisibilities } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SessionVisibilitySwitch',
  component: SessionVisibilitySwitch,
  args: {
    value: SessionVisibilities.PUBLIC.value,
    onChange: fn(),
  },
} satisfies Meta<typeof SessionVisibilitySwitch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Public: Story = { name: '公開' };

export const FollowersOnly: Story = {
  name: 'フォロワー限定',
  args: { value: SessionVisibilities.FOLLOWERS_ONLY.value },
};

export const Setting: Story = {
  name: '設定',
  args: {
    appearance: 'setting',
    description: 'オンにすると、フォロワーだけが募集を見られます',
  },
};
