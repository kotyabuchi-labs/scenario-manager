import { mockFeedbackDetail } from '../../__mocks__/feedbackDetailMocks';
import { FeedbackDetailHeader } from './FeedbackDetailHeader';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/FeedbackDetailHeader',
  component: FeedbackDetailHeader,
  args: {
    feedback: mockFeedbackDetail,
    headingId: 'feedback-title',
    isModerator: false,
  },
} satisfies Meta<typeof FeedbackDetailHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Closed: Story = {
  name: '完了（投票できない）',
  args: { feedback: { ...mockFeedbackDetail, status: 'DONE' } },
};

export const Moderator: Story = { name: '運営', args: { isModerator: true } };
