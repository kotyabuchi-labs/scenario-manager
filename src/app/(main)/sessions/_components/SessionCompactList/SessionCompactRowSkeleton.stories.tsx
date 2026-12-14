import { SessionCompactRowSkeleton } from './SessionCompactRowSkeleton';

import { SkeletonStatus } from '@/components/elements/skeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionCompactRowSkeleton',
  component: SessionCompactRowSkeleton,
  decorators: [
    (Story) => (
      <SkeletonStatus label="セッションを読み込み中">
        <ul>
          <Story />
        </ul>
      </SkeletonStatus>
    ),
  ],
} satisfies Meta<typeof SessionCompactRowSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };
