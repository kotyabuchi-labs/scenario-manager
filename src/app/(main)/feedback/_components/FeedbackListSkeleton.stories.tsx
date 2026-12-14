import { FeedbackListSkeleton } from './FeedbackListSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/一覧/Components/FeedbackListSkeleton',
  component: FeedbackListSkeleton,
} satisfies Meta<typeof FeedbackListSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Compact: Story = { name: '縮めた一覧', args: { compact: true } };
