import { mockFeedbackDetail } from '../../__mocks__/feedbackDetailMocks';
import { MergedFeedbacks } from './MergedFeedbacks';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/MergedFeedbacks',
  component: MergedFeedbacks,
  args: { feedback: mockFeedbackDetail, listQuery: '' },
} satisfies Meta<typeof MergedFeedbacks>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MultiplePosts: Story = { name: '複数の投稿' };
