import { SessionStats } from './SessionStats';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionStats',
  component: SessionStats,
  decorators: [
    (Story) => (
      <BrowsePanel layout="detail">
        <Story />
      </BrowsePanel>
    ),
  ],
  args: {
    session: {
      maxParticipantCount: 4,
      scenario: {
        scenarioId: 'scenario-1',
        name: '深淵の呼び声',
        minPlaytime: 240,
        maxPlaytime: 300,
        system: null,
      },
    },
    confirmedCount: 3,
    schedule: {
      date: '2026-12-06',
      startTime: '20:00',
      endTime: '00:00',
      endDate: '2026-12-07',
    },
  },
} satisfies Meta<typeof SessionStats>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Confirmed: Story = { name: '日程確定' };
export const Undecided: Story = {
  name: '未定',
  args: {
    schedule: null,
    session: { scenario: null, maxParticipantCount: 0 },
    confirmedCount: 0,
  },
};
