import { FeedbackCardSkeleton } from './FeedbackCardSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/一覧/Components/FeedbackCardSkeleton',
  component: FeedbackCardSkeleton,
} satisfies Meta<typeof FeedbackCardSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
