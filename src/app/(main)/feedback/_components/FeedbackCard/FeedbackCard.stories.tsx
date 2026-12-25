import {
  exampleFeedback,
  feedbackViewerId,
} from '../../__mocks__/feedbackMocks';
import { FeedbackCard } from './FeedbackCard';

import type { Meta, StoryObj } from '@storybook/react';

const href = `/feedback/${exampleFeedback.feedbackId}` as const;
const Card = FeedbackCard<typeof href>;

const meta = {
  title: 'Pages/Feedback/一覧/Components/FeedbackCard',
  component: Card,
  parameters: {
    layout: 'padded',
    nextjs: { appDirectory: true },
  },
  args: {
    feedback: exampleFeedback,
    href,
    viewerId: feedbackViewerId,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const OwnPost: Story = {
  name: '自分の投稿',
  args: {
    viewerId: exampleFeedback.userId,
    feedback: { ...exampleFeedback, hasVoted: true },
  },
};

export const Closed: Story = {
  name: '完了（投票できない）',
  args: { feedback: { ...exampleFeedback, status: 'DONE' } },
};

export const LongText: Story = {
  name: '長い文',
  args: {
    feedback: {
      ...exampleFeedback,
      title:
        'シナリオ検索で複数のタグを指定したときに意図した組み合わせのシナリオだけを表示してほしい',
      description:
        'タグを複数選んだときに、すべての条件に合うシナリオを絞り込みたいです。'.repeat(
          5,
        ),
    },
  },
};
