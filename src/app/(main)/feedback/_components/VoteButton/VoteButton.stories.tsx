import { VoteButton } from './VoteButton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/一覧/Components/VoteButton',
  component: VoteButton,
  parameters: { layout: 'centered' },
  args: {
    feedbackId: 'feedback-1',
    initialHasVoted: false,
    initialVoteCount: 12,
  },
  tags: ['autodocs'],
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
