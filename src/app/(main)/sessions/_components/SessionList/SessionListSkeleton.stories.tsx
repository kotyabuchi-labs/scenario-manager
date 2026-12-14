import { SessionListSkeleton } from './SessionListSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/一覧/Components/SessionListSkeleton',
  component: SessionListSkeleton,
  tags: ['autodocs'],
  args: { label: '参加予定を読み込み中' },
} satisfies Meta<typeof SessionListSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
