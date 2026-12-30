import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../.storybook/components/PageStoryFrame';
import {
  emptyUserViewModel,
  followedUserViewModel,
  otherUserViewModel,
  ownUserViewModel,
} from './__mocks__/userDetail';
import { UserDetailContent } from './_components/UserDetailContent';
import UserDetailError from './error';
import UserProfileLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Users/詳細',
  component: UserDetailContent,
  args: { viewModel: ownUserViewModel },
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/users/@${ownUserViewModel.user.userName}` },
    },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story, { args }) => (
      <PageStoryFrame
        user={
          args.viewModel.isOwnProfile
            ? {
                ...pageStoryUser,
                userId: args.viewModel.user.userId,
                userName: args.viewModel.user.userName,
                nickname: args.viewModel.user.nickname,
                avatar: args.viewModel.user.image,
              }
            : {
                ...pageStoryUser,
                userId: 'story-viewer',
                userName: 'akane',
                nickname: 'あかね',
              }
        }
      >
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof UserDetailContent>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const OwnProfile: Story = { name: '本人' };
export const OwnProfileMobile: Story = {
  name: '本人（スマホ）',
  globals: mobile,
};

export const OtherProfile: Story = {
  name: '他人',
  args: { viewModel: otherUserViewModel },
};
export const OtherProfileMobile: Story = {
  ...OtherProfile,
  name: '他人（スマホ）',
  globals: mobile,
};

export const Followed: Story = {
  name: 'フォロー中の主催者',
  args: { viewModel: followedUserViewModel },
};
export const FollowedMobile: Story = {
  ...Followed,
  name: 'フォロー中の主催者（スマホ）',
  globals: mobile,
};

export const FollowLoadFailed: Story = {
  name: 'フォローの一覧を読み込めない',
  args: {
    viewModel: { ...ownUserViewModel, follow: { type: 'own', people: null } },
  },
};
export const FollowLoadFailedMobile: Story = {
  ...FollowLoadFailed,
  name: 'フォローの一覧を読み込めない（スマホ）',
  globals: mobile,
};

export const Empty: Story = {
  name: '空',
  args: { viewModel: emptyUserViewModel },
  parameters: {
    nextjs: {
      navigation: { pathname: `/users/@${emptyUserViewModel.user.userName}` },
    },
  },
};
export const EmptyMobile: Story = {
  ...Empty,
  name: '空（スマホ）',
  globals: mobile,
};

export const Loading: Story = {
  name: '読み込み中',
  render: () => <UserProfileLoading />,
};
export const LoadingMobile: Story = {
  ...Loading,
  name: '読み込み中（スマホ）',
  globals: mobile,
};

const loadError = new Error('公開プロフィールを取得できませんでした');
export const LoadError: Story = {
  name: 'エラー',
  render: () => <UserDetailError error={loadError} retry={() => {}} />,
};
export const LoadErrorMobile: Story = {
  ...LoadError,
  name: 'エラー（スマホ）',
  globals: mobile,
};
