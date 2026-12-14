import { SessionCompactRowsSkeleton } from './SessionCompactRowsSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionCompactRowsSkeleton',
  component: SessionCompactRowsSkeleton,
} satisfies Meta<typeof SessionCompactRowsSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };
