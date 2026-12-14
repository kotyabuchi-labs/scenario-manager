import { ScheduleWorkspaceSkeleton } from './ScheduleWorkspaceSkeleton';

import { SkeletonStatus } from '@/components/elements/skeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/ScheduleWorkspaceSkeleton',
  component: ScheduleWorkspaceSkeleton,
  decorators: [
    (Story) => (
      <SkeletonStatus label="日程調整を読み込み中">
        <Story />
      </SkeletonStatus>
    ),
  ],
} satisfies Meta<typeof ScheduleWorkspaceSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Submit: Story = {
  name: 'スケジュールの提出',
  args: { mode: 'submit' },
};

export const Confirm: Story = { name: '日程の確定', args: { mode: 'confirm' } };
