import { expect, mocked } from 'storybook/test';

import { mockComments } from '../../__mocks__/feedbackDetailMocks';
import { exampleFeedback } from '../../__mocks__/feedbackMocks';
import { createCommentAction } from '../../actions';
import { COMMENT_FAILED_MESSAGE } from '../../messages';
import { CommentSection } from './CommentSection';

import { AuthProvider } from '@/context';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { AuthUser } from '@/context';

const member: AuthUser = {
  userId: '01JUSER00000000000000000001',
  userName: 'test_user',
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

export const WithdrawnUser: Story = {
  name: '退会した利用者のコメント',
  args: {
    comments: mockComments.map((comment) =>
      comment.isOfficial ? comment : { ...comment, user: null },
    ),
  },
};

export const Empty: Story = { name: '空', args: { comments: [] } };

export const Sending: Story = {
  name: '送信中',
  beforeEach: () => {
    mocked(createCommentAction).mockReturnValueOnce(
      new Promise(() => undefined),
    );
  },
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('textbox', { name: 'コメント' });
    await userEvent.type(input, '応援しています');
    await userEvent.click(canvas.getByRole('button', { name: 'コメントする' }));
    await expect(await canvas.findByText('応援しています')).toBeVisible();
    await expect(input).toHaveValue('');
    await expect(input).toHaveAttribute('readonly');
  },
};

export const SendFailed: Story = {
  name: '送信に失敗',
  beforeEach: () => {
    mocked(createCommentAction).mockResolvedValueOnce(
      err({ message: COMMENT_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('textbox', { name: 'コメント' });
    await userEvent.type(input, '応援しています');
    await userEvent.click(canvas.getByRole('button', { name: 'コメントする' }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      COMMENT_FAILED_MESSAGE,
    );
    await expect(input).toHaveValue('応援しています');
  },
};

export const SendUnconfirmed: Story = {
  name: '送信の結果が分からない',
  beforeEach: () => {
    mocked(createCommentAction).mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
  },
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('textbox', { name: 'コメント' });
    await userEvent.type(input, '応援しています');
    await userEvent.click(canvas.getByRole('button', { name: 'コメントする' }));
    // 裏で送り直してから知らせる
    await expect(
      await canvas.findByRole('alert', {}, { timeout: 10_000 }),
    ).toHaveTextContent(
      'サーバーに接続できず、コメントを送れたか確認できませんでした',
    );
    await expect(input).toHaveValue('応援しています');
  },
};
