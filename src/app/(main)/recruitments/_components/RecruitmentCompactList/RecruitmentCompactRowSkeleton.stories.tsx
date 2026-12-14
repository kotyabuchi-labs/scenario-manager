import { RecruitmentCompactRowSkeleton } from './RecruitmentCompactRowSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Recruitments/詳細/Components/RecruitmentCompactRowSkeleton',
  component: RecruitmentCompactRowSkeleton,
  decorators: [
    (Story) => (
      <ul>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof RecruitmentCompactRowSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
