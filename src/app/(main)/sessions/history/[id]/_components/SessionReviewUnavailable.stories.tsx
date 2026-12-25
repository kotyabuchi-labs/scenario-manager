import { SessionReviewUnavailable } from './SessionReviewUnavailable';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/SessionReviewUnavailable',
  component: SessionReviewUnavailable,
} satisfies Meta<typeof SessionReviewUnavailable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
