import { PlayHistoryList } from './PlayHistoryList';
import { PlayHistoryMonths } from './PlayHistoryMonths';
import { PlayHistoryRowSkeleton } from './PlayHistoryRowSkeleton';

import { SkeletonStatus } from '@/components/elements/skeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/PlayHistoryRowSkeleton',
  component: PlayHistoryRowSkeleton,
  decorators: [
    (Story) => (
      <SkeletonStatus label="セッション履歴を読み込み中">
        <PlayHistoryMonths>
          <PlayHistoryList>
            <Story />
          </PlayHistoryList>
        </PlayHistoryMonths>
      </SkeletonStatus>
    ),
  ],
} satisfies Meta<typeof PlayHistoryRowSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
