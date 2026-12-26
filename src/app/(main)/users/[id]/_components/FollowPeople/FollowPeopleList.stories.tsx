import { followPeople } from '../../__mocks__/userDetail';
import { FollowPeopleList } from './FollowPeopleList';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Users/詳細/Components/FollowPeopleList',
  component: FollowPeopleList,
  args: {
    kind: 'followers',
    people: followPeople.followers,
    onRemove: () => {},
  },
} satisfies Meta<typeof FollowPeopleList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Followers: Story = { name: 'フォロワー' };

export const Following: Story = {
  name: 'フォロー中',
  args: { kind: 'following', people: followPeople.following },
};

export const NoFollowers: Story = {
  name: 'フォロワーがいない',
  args: { people: [] },
};

export const NoFollowing: Story = {
  name: '誰もフォローしていない',
  args: { kind: 'following', people: [] },
};

export const LoadFailed: Story = {
  name: '読み込めない',
  args: { people: null },
};
