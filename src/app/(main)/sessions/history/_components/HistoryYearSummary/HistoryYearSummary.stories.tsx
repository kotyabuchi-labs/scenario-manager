import { fn } from 'storybook/test';

import { HistoryYearSummary } from './HistoryYearSummary';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
  title: 'Pages/Sessions/履歴/Components/HistoryYearSummary',
  component: HistoryYearSummary,
  parameters: { layout: 'padded' },
  args: {
    summary: {
      sessionCount: 24,
      keeperCount: 9,
      playMinutes: 5760,
      companionCount: 17,
    },
    isLoading: false,
    isError: false,
    onRetry: fn(),
  },
} satisfies Meta<typeof HistoryYearSummary>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Loading: Story = {
  name: '読み込み中',
  args: { isLoading: true },
};

export const Failed: Story = {
  name: '取得失敗',
  args: { isError: true },
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
