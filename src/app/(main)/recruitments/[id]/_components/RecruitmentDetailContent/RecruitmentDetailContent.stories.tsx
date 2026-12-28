import { fn } from 'storybook/test';

import {
  recruitmentDetailPath,
  recruitmentId,
} from '../../../__mocks__/RecruitmentsStoryFrame';
import {
  RecruitmentDetailContent,
  type RecruitmentDetailContentProps,
} from './RecruitmentDetailContent';

import { mockSession } from '@/app/(main)/sessions/[id]/__mocks__/detailMocks';
import { ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionDetailView } from '@/app/(main)/sessions/interface';

const session: SessionDetailView = {
  ...mockSession,
  gameSessionId: recruitmentId,
  maxParticipantCount: 4,
  remainingSeatCount: 2,
  schedulePhase: 'CONFIRMED',
  scheduleDate: '2026-12-13T14:00:00+09:00',
  scheduleTimeBlocks: [
    {
      gameScheduleTimeBlockId: 'date-1',
      startAt: '2026-12-13T05:00:00Z',
      endAt: '2026-12-13T09:00:00Z',
    },
  ],
  links: [
    ...mockSession.links,
    {
      linkId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
      sessionId: recruitmentId,
      linkType: 'CCFOLIA',
      label: null,
      url: 'https://example.com/room',
      createdAt: mockSession.createdAt,
      updatedAt: mockSession.updatedAt,
    },
  ],
};

const meta = {
  title: 'Pages/Recruitments/詳細/Components/RecruitmentDetailContent',
  component: RecruitmentDetailContent,
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: recruitmentDetailPath },
    },
  },
  args: {
    session,
    currentUserId: '01HVISITOR0000000000000001',
    onApply: fn<RecruitmentDetailContentProps['onApply']>(() =>
      Promise.resolve(ok(undefined)),
    ),
    onCancel: fn<RecruitmentDetailContentProps['onCancel']>(() =>
      Promise.resolve(ok(undefined)),
    ),
  },
} satisfies Meta<typeof RecruitmentDetailContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '未申請' };
export const Guest: Story = {
  name: '未ログイン',
  args: { currentUserId: null },
};
export const Pending: Story = {
  name: '申請中',
  args: { participantStatus: 'PENDING' },
};
export const Full: Story = {
  name: '満席',
  args: {
    session: { ...session, maxParticipantCount: 2, remainingSeatCount: 0 },
  },
};
export const Unscheduled: Story = {
  name: '日程未定',
  args: {
    session: {
      ...session,
      scheduleDate: null,
      scheduleTimeBlocks: [],
      schedulePhase: 'ADJUSTING',
    },
  },
};
export const LongDescription: Story = {
  name: '長い募集文',
  args: {
    session: {
      ...session,
      sessionDescription: [
        '初めての方も歓迎です。キャラクターの作成から一緒に行います。',
        '当日はDiscordで通話しながら進めます。途中で休憩を取るので、席を外すときはお声がけください。',
        '準備するものや集合時間は、参加が確定した後にセッション詳細から確認できます。',
      ]
        .join('\n\n')
        .repeat(8),
    },
  },
};
