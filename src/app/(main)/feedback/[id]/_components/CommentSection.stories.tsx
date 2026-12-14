import { mockComments } from '../../__mocks__/feedbackDetailMocks';
import { exampleFeedback } from '../../__mocks__/feedbackMocks';
import { CommentSection } from './CommentSection';

import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';
import type { AuthUser } from '@/context';

const member: AuthUser = {
  userId: '01JUSER00000000000000000001',
  discordId: '123456789',
  nickname: 'テストユーザー',
  avatar: null,
  role: 'MEMBER',
};

const meta = {
  title: 'Pages/Feedback/詳細/Components/CommentSection',
  component: CommentSection,
  parameters: { layout: 'padded' },
  decorators: [
    (Story, { parameters }) => (
      <AuthProvider
        initialUser={
          parameters.isModerator ? { ...member, role: 'MODERATOR' } : member
        }
      >
        <Story />
      </AuthProvider>
    ),
  ],
  args: {
    feedbackId: exampleFeedback.feedbackId,
    comments: mockComments,
    isLoggedIn: true,
  },
} satisfies Meta<typeof CommentSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Moderator: Story = {
  name: '運営',
  parameters: { isModerator: true },
};

export const NotLoggedIn: Story = {
  name: '未ログイン',
  args: { isLoggedIn: false },
};

export const Empty: Story = { name: '空', args: { comments: [] } };
