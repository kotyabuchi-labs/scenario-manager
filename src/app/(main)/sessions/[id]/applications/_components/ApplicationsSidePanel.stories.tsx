import { fn } from 'storybook/test';

import { ApplicationsSidePanel } from './ApplicationsSidePanel';

import type { Meta, StoryObj } from '@storybook/react';
import type { Route } from 'next';

const meta = {
  title: 'Pages/Sessions/参加申請管理/Components/ApplicationsSidePanel',
  component: ApplicationsSidePanel,
  args: {
    backHref: '/sessions/example' as Route,
    summary: {
      sessionName: '深淵の呼び声',
      sessionPhase: 'RECRUITING',
      scheduleDate: '2026-12-13',
      maxParticipantCount: 4,
      remainingSeatCount: 2,
      keeper: null,
      scheduleTimeBlocks: [
        { startAt: '2026-12-13T05:00:00Z', endAt: '2026-12-13T09:00:00Z' },
      ],
    },
    occupied: 2,
    spectatorCount: 1,
    counts: { all: 5, pending: 2, confirmed: 3 },
    status: 'pending',
    q: '',
    onStatusChange: fn(),
    onSearchChange: fn(),
  },
} satisfies Meta<typeof ApplicationsSidePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Searching: Story = {
  name: '検索中',
  args: { status: 'all', q: '山田' },
};
