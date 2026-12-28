import {
  emptyUserViewModel,
  otherUserViewModel,
  ownUserViewModel,
} from '../__mocks__/userDetail';
import { UserProfilePanel } from './UserProfilePanel';

import type { Meta, StoryObj } from '@storybook/react';

const { user, memberSince, lastLoginDate, playStats, reviewCount } =
  ownUserViewModel;
const meta = {
  title: 'Pages/Users/詳細/Components/UserProfilePanel',
  component: UserProfilePanel,
  args: {
    user,
    memberSince,
    lastLoginDate,
    playStats,
    reviewCount,
    isOwnProfile: true,
    follow: ownUserViewModel.follow,
  },
} satisfies Meta<typeof UserProfilePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OwnProfile: Story = { name: '本人' };
export const OtherProfile: Story = {
  name: '他人',
  args: { isOwnProfile: false, follow: otherUserViewModel.follow },
};
export const Empty: Story = {
  name: '自己紹介・最終ログインなし',
  args: {
    user: emptyUserViewModel.user,
    memberSince: emptyUserViewModel.memberSince,
    lastLoginDate: null,
    playStats: emptyUserViewModel.playStats,
    reviewCount: 0,
    isOwnProfile: false,
    follow: emptyUserViewModel.follow,
  },
};
