import { fn } from 'storybook/test';

import { exampleFeedback } from '../../__mocks__/feedbackMocks';
import { DEFAULT_FEEDBACK_FILTERS } from '../../searchParams';
import { FeedbackCompactList } from './FeedbackCompactList';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/FeedbackCompactList',
  component: FeedbackCompactList,
  args: {
    feedbacks: [
      exampleFeedback,
      {
        ...exampleFeedback,
        feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
        title: 'シナリオ検索のタグが正しく絞り込まれない',
        category: 'BUG',
        status: 'IN_PROGRESS',
        voteCount: 17,
      },
    ],
    selectedFeedbackId: exampleFeedback.feedbackId,
    listQuery: '',
    filters: {
      values: { ...DEFAULT_FEEDBACK_FILTERS, sort: 'votes' },
      onChange: fn(),
      onClear: fn(),
    },
    totalCount: 2,
  },
} satisfies Meta<typeof FeedbackCompactList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '選択中の投稿あり' };
export const Empty: Story = {
  name: '空',
  args: { feedbacks: [], totalCount: 0 },
};
export const Loading: Story = {
  name: '読み込み中',
  args: {
    feedbacks: [],
    isLoading: true,
    isInitialLoading: true,
    totalCount: undefined,
  },
};
