import { mockSession } from '../../__mocks__/detailMocks';
import { SessionCountdownCard } from './SessionCountdownCard';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionCountdownCard',
  component: SessionCountdownCard,
  args: {
    session: { ...mockSession, sessionPhase: 'PREPARATION' },
    today: '2026-12-02',
    confirmedCount: 2,
    userRole: 'manager',
    schedule: {
      date: '2026-12-06',
      startTime: '20:00',
      endTime: '00:00',
      endDate: '2026-12-07',
    },
  },
} satisfies Meta<typeof SessionCountdownCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Upcoming: Story = { name: '予定' };
export const Today: Story = { name: '当日', args: { today: '2026-12-06' } };
export const Undecided: Story = { name: '未定', args: { schedule: null } };
export const AsParticipant: Story = {
  name: '参加者',
  args: { userRole: 'participant' },
};
