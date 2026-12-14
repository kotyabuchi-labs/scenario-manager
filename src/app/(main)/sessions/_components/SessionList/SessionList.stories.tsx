import { createUpcomingSession } from '../../__mocks__/sessionMocks';
import { SessionList } from './SessionList';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/一覧/Components/SessionList',
  component: SessionList,
  tags: ['autodocs'],
} satisfies Meta<typeof SessionList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MySessions: Story = {
  name: '自分のセッション',
  args: {
    sessions: [
      createUpcomingSession({
        myRole: 'KEEPER',
        actionLabel: '申請を確認',
        isHost: true,
        isOrganizer: true,
        pendingApplicationCount: 2,
      }),
      createUpcomingSession({
        gameSessionId: '01HSESSION0000000000000002',
        sessionName: '星辰の間',
        myRole: 'PLAYER',
        sessionPhase: 'PREPARATION',
        actionLabel: 'スケジュールを提出',
        hasAvailabilitySubmission: false,
      }),
    ],
  },
};

export const EmptyList: Story = {
  name: '空の一覧',
  args: {
    sessions: [],
  },
};
