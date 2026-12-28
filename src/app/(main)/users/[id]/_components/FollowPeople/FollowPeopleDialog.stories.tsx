import { followPeople } from '../../__mocks__/userDetail';
import { FollowPeopleDialog } from './FollowPeopleDialog';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Users/詳細/Components/FollowPeopleDialog',
  component: FollowPeopleDialog,
  args: {
    kind: 'followers',
    people: followPeople.followers,
    open: true,
    onClose: () => {},
  },
} satisfies Meta<typeof FollowPeopleDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Followers: Story = { name: 'フォロワー' };
export const FollowersMobile: Story = {
  name: 'フォロワー（スマホ）',
  globals: mobile,
};

export const Following: Story = {
  name: 'フォロー中',
  args: { kind: 'following', people: followPeople.following },
};

export const Empty: Story = {
  name: 'フォロワーがいない',
  args: { people: [] },
};

export const LoadFailed: Story = {
  name: '読み込めない',
  args: { people: null },
};
