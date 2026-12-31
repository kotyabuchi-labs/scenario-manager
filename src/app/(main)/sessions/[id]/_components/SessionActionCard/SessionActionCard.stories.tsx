import { fn } from 'storybook/test';

import { pageStoryUser } from '../../../../../../../.storybook/components/PageStoryFrame';
import { mockSession } from '../../__mocks__/detailMocks';
import { SessionActionCard } from './SessionActionCard';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';

const viewerId = '01HPLAYER000000000000000001';

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionActionCard',
  component: SessionActionCard,
  decorators: [
    (Story, { args }) => (
      <AuthProvider
        initialUser={
          args.currentUserId
            ? { ...pageStoryUser, userId: args.currentUserId }
            : null
        }
      >
        <AuthPromptProvider>
          <Story />
        </AuthPromptProvider>
      </AuthProvider>
    ),
  ],
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/sessions/${mockSession.gameSessionId}` },
    },
  },
  args: {
    session: mockSession,
    userRole: 'guest',
    currentUserId: viewerId,
    onEditCapacity: fn(),
  },
} satisfies Meta<typeof SessionActionCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Guest: Story = { name: '未参加' };

export const LoggedOutGuest: Story = {
  name: '未ログイン',
  args: { currentUserId: null },
};

export const Pending: Story = {
  name: '承認待ち',
  args: { userRole: 'participant', participantStatus: 'PENDING' },
};

export const Participant: Story = {
  name: '参加者',
  args: { userRole: 'participant', participantStatus: 'CONFIRMED' },
};

export const InProgress: Story = {
  name: '参加者（進行中）',
  args: {
    ...Participant.args,
    session: { ...mockSession, sessionPhase: 'IN_PROGRESS' },
  },
};

export const AvailabilitySubmitted: Story = {
  name: 'スケジュール提出済み',
  args: { ...Participant.args, hasAvailabilitySubmission: true },
};

export const Full: Story = {
  name: '満席',
  args: { session: { ...mockSession, remainingSeatCount: 0 } },
};
