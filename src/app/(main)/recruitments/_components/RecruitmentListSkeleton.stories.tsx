import { RecruitmentListSkeleton } from './RecruitmentListSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Recruitments/一覧/Components/RecruitmentListSkeleton',
  component: RecruitmentListSkeleton,
} satisfies Meta<typeof RecruitmentListSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Compact: Story = { name: '縮めた一覧', args: { compact: true } };
