import { ApplicationCardSkeleton } from './ApplicationCardSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/参加申請管理/Components/ApplicationCardSkeleton',
  component: ApplicationCardSkeleton,
} satisfies Meta<typeof ApplicationCardSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
