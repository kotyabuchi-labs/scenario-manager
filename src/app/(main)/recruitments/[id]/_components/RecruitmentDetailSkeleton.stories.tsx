import { RecruitmentDetailSkeleton } from './RecruitmentDetailSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Recruitments/詳細/Components/RecruitmentDetailSkeleton',
  component: RecruitmentDetailSkeleton,
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof RecruitmentDetailSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
