import {
  createMySession,
  createUpcomingSession,
  toCalendarSession,
} from '../../__mocks__/sessionMocks';
import { SessionCompactRow } from './SessionCompactRow';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionCompactRow',
  component: SessionCompactRow,
  args: {
    session: createUpcomingSession({
      scheduleDate: '2026-11-08T13:00:00+09:00',
      schedulePhase: 'CONFIRMED',
      sessionPhase: 'PREPARATION',
      myRole: 'PLAYER',
    }),
    listQuery: '',
  },
} satisfies Meta<typeof SessionCompactRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Selected: Story = { name: '選択中', args: { isSelected: true } };
export const Pending: Story = {
  name: '承認待ち',
  args: {
    session: createUpcomingSession({ isHost: true, isOrganizer: true }),
  },
};

export const CalendarRow: Story = {
  name: 'カレンダーの行',
  args: {
    session: toCalendarSession(
      createMySession({
        scheduleDate: '2026-11-08T13:00:00+09:00',
        schedulePhase: 'CONFIRMED',
        sessionPhase: 'PREPARATION',
        myRole: 'PLAYER',
      }),
    ),
    listQuery: '?view=calendar&month=2026-11',
  },
};
