import { SessionSummaryCard } from './SessionSummaryCard';

import type { Meta, StoryObj } from '@storybook/react';
import type { ApplicationSessionSummary } from '../interface';

const summary: ApplicationSessionSummary = {
  sessionName: '深淵の呼び声',
  sessionPhase: 'RECRUITING',
  scheduleDate: '2026-12-13',
  maxParticipantCount: 4,
  remainingSeatCount: 2,
  keeper: null,
  scheduleTimeBlocks: [
    { startAt: '2026-12-13T05:00:00Z', endAt: '2026-12-13T09:00:00Z' },
  ],
};

const meta = {
  title: 'Pages/Sessions/参加申請管理/Components/SessionSummaryCard',
  component: SessionSummaryCard,
  args: { summary, occupied: 2, spectatorCount: 1 },
} satisfies Meta<typeof SessionSummaryCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithoutSchedule: Story = {
  name: '日程なし',
  args: {
    summary: { ...summary, scheduleDate: null, scheduleTimeBlocks: [] },
  },
};
