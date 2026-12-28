import { mocked } from 'storybook/test';

import { otherUserViewModel } from '../__mocks__/userDetail';
import { setFollowAction } from '../follow/actions';
import { FollowButton } from './FollowButton';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const { userId, nickname } = otherUserViewModel.user;

const meta = {
  title: 'Pages/Users/詳細/Components/FollowButton',
  component: FollowButton,
  args: { userId, nickname, isFollowing: false, isLoggedIn: true },
} satisfies Meta<typeof FollowButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Following: Story = {
  name: 'フォロー中',
  args: { isFollowing: true },
};

export const Guest: Story = {
  name: '未ログイン',
  args: { isLoggedIn: false },
};

export const Failed: Story = {
  name: '保存に失敗',
  beforeEach: () => {
    mocked(setFollowAction).mockResolvedValue(
      err({ message: 'フォローを変更できませんでした' }),
    );
  },
};
