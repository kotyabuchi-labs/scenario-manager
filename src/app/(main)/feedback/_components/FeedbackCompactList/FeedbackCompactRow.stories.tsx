import { exampleFeedback } from '../../__mocks__/feedbackMocks';
import { FeedbackCompactRow } from './FeedbackCompactRow';
import { rows } from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/FeedbackCompactRow',
  component: FeedbackCompactRow,
  decorators: [
    (Story) => (
      <ul className={rows}>
        <Story />
      </ul>
    ),
  ],
  args: { feedback: exampleFeedback, listQuery: '', isSelected: false },
} satisfies Meta<typeof FeedbackCompactRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Selected: Story = {
  name: '選択中',
  args: { isSelected: true },
};
