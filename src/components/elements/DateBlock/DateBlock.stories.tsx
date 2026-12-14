import { DateBlock } from './DateBlock';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/DateBlock',
  component: DateBlock,
  parameters: { layout: 'centered' },
  args: { date: '2026-12-06' },
} satisfies Meta<typeof DateBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Large: Story = { name: '大' };

export const Small: Story = { name: '小', args: { size: 'small' } };

export const MonthGrouped: Story = {
  name: '月ごとにまとめる',
  args: { size: 'monthGrouped' },
};

export const Pending: Story = { name: '承認待ち', args: { date: null } };

export const SmallPending: Story = {
  name: '小・承認待ち',
  args: { date: null, size: 'small' },
};

export const Selected: Story = {
  name: '選択中',
  args: { size: 'small', isHighlighted: true },
};

export const SelectedPending: Story = {
  name: '選択中・承認待ち',
  args: { date: null, size: 'small', isHighlighted: true },
};

export const Loading: Story = { name: '読み込み中', args: { isLoading: true } };
