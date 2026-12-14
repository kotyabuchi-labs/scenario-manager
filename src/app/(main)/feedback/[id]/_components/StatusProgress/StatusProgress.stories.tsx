import { StatusProgress } from './StatusProgress';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
  title: 'Pages/Feedback/詳細/Components/StatusProgress',
  component: StatusProgress,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof StatusProgress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Planned: Story = {
  name: '対応予定（履歴あり）',
  args: {
    progress: {
      kind: 'steps',
      steps: [
        { status: 'NEW', state: 'reached', changedAt: '2025-11-18T00:00:00Z' },
        { status: 'TRIAGED', state: 'reached', changedAt: null },
        {
          status: 'PLANNED',
          state: 'current',
          changedAt: '2026-11-18T00:00:00Z',
        },
        { status: 'IN_PROGRESS', state: 'upcoming', changedAt: null },
        { status: 'DONE', state: 'upcoming', changedAt: null },
      ],
    },
  },
};

export const WontFix: Story = {
  name: '対応しない',
  args: {
    progress: {
      kind: 'closed',
      status: 'WONT_FIX',
      changedAt: '2026-11-18T00:00:00Z',
      mergedIntoId: null,
    },
  },
};

export const Duplicate: Story = {
  name: '重複',
  args: {
    progress: {
      kind: 'closed',
      status: 'DUPLICATE',
      changedAt: '2026-11-18T00:00:00Z',
      mergedIntoId: '01JFEEDBACK0001',
    },
  },
};
