import { useState } from 'react';

import { SessionVisibilityField } from './SessionVisibilityField';

import { SessionVisibilities } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SessionVisibilityField',
  component: SessionVisibilityField,
  args: {
    value: SessionVisibilities.PUBLIC.value,
    onChange: () => {},
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <SessionVisibilityField {...args} value={value} onChange={setValue} />
    );
  },
} satisfies Meta<typeof SessionVisibilityField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Public: Story = { name: '全体公開' };

export const FollowersOnly: Story = {
  name: 'フォロワーのみ',
  args: { value: SessionVisibilities.FOLLOWERS_ONLY.value },
};

export const LinkOnly: Story = {
  name: 'URLを知っている人だけ',
  args: { value: SessionVisibilities.LINK_ONLY.value },
};

export const Horizontal: Story = {
  name: '横並び',
  args: { orientation: 'horizontal' },
};
