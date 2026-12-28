import { followPeople } from '../../__mocks__/userDetail';
import { FollowPeople } from './FollowPeople';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Users/詳細/Components/FollowPeople',
  component: FollowPeople,
  args: { people: followPeople },
} satisfies Meta<typeof FollowPeople>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Empty: Story = {
  name: '0人',
  args: { people: { following: [], followers: [] } },
};

export const LoadFailed: Story = {
  name: '読み込めない',
  args: { people: null },
};
