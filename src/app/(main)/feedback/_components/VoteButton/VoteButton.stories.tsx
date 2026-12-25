import { expect, mocked } from 'storybook/test';

import { toggleVoteAction } from '../../actions';
import { VOTE_FAILED_MESSAGE } from '../../messages';
import { VoteButton } from './VoteButton';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/一覧/Components/VoteButton',
  component: VoteButton,
  parameters: { layout: 'centered' },
  args: {
    feedbackId: 'feedback-1',
    status: 'NEW',
    initialHasVoted: false,
    initialVoteCount: 12,
  },
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <JotaiProvider>
        <SystemMessage />
        <Story />
      </JotaiProvider>
    ),
  ],
} satisfies Meta<typeof VoteButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Voted: Story = {
  name: '投票済み',
  args: { initialHasVoted: true, initialVoteCount: 42 },
};

export const ZeroVotes: Story = {
  name: '投票0件',
  args: { initialVoteCount: 0 },
};

export const Large: Story = {
  name: '大',
  args: { size: 'large', initialHasVoted: true },
};

export const Closed: Story = {
  name: '完了（投票できない）',
  args: { status: 'DONE' },
};

export const VoteStateUnknown: Story = {
  name: '投票の状態を取得できない',
  args: { initialHasVoted: null },
};

export const VoteFailed: Story = {
  name: '投票に失敗',
  beforeEach: () => {
    mocked(toggleVoteAction).mockResolvedValueOnce(
      err({ message: VOTE_FAILED_MESSAGE }),
    );
  },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: '投票する' });
    await userEvent.click(button);
    await expect(await canvas.findByText(VOTE_FAILED_MESSAGE)).toBeVisible();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(button).toHaveTextContent(String(args.initialVoteCount));
  },
};
