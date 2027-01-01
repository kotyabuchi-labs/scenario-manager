import { pageStoryUser } from '../../../../../../.storybook/components/PageStoryFrame';
import { createScenarioSystem } from '../../__mocks__/sessionMocks';
import {
  mockCreatedTemplate,
  mockSelectableTemplate,
} from '../__mocks__/channelTemplateMocks';
import {
  cancelledSession,
  completedSession,
  emptySession,
  inProgressSession,
  mockSession,
  mockTimeline,
  preparationSession,
} from '../__mocks__/detailMocks';
import { SessionDetailContent } from './SessionDetailContent';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';
import type { TimelineEvent } from '../../interface';

// --- Meta ---

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionDetailContent',
  component: SessionDetailContent,
  // 実際の画面は viewModel がシステムの一覧を返し、シナリオを選び直すときの絞り込みに使う
  args: {
    systems: [
      createScenarioSystem(),
      createScenarioSystem({
        systemId: '01HSYSTEM00000000000000002',
        name: 'エモクロアTRPG',
        color: 'oklch(0.674 0.103 330)',
      }),
      createScenarioSystem({
        systemId: '01HSYSTEM00000000000000003',
        name: 'ソード・ワールド2.5',
        color: 'oklch(0.674 0.103 30)',
      }),
    ],
  },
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
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/sessions/01ARZ3NDEKTSV4RRFFQ69G5FAV' },
    },
  },
} satisfies Meta<typeof SessionDetailContent>;

export default meta;

type Story = StoryObj<typeof meta>;

// --- Stories ---

const storySession = {
  ...mockSession,
  creator: mockSession.keeper ?? mockSession.creator,
  participants: mockSession.participants.map((participant) => ({
    ...participant,
    participantStatus: 'CONFIRMED' as const,
  })),
};

/**
 * 主催者向けの基本表示。
 */
export const Default: Story = {
  name: '既定',
  args: {
    today: '2026-03-17',
    session: storySession,
    timeline: mockTimeline,
    channelTemplate: mockSelectableTemplate,
    userRole: 'manager',
    canAssignPlayerSlots: true,
    currentUserId: '01HKEEPER00000000000000001',
  },
};

/**
 * participantロールで表示。編集ボタン・GMメモは非表示。
 */
export const AsParticipant: Story = {
  name: '参加者',
  args: {
    today: '2026-03-17',
    session: {
      ...storySession,
      participants: storySession.participants.map((participant) => ({
        ...participant,
        characterSheetUrl:
          participant.userId === '01HPLAYER000000000000000001'
            ? participant.characterSheetUrl
            : null,
      })),
    },
    timeline: mockTimeline,
    userRole: 'participant',
    participantStatus: 'CONFIRMED',
    currentUserId: '01HPLAYER000000000000000001',
  },
};

/**
 * guestロールで表示。編集ボタン・GMメモは非表示。
 */
export const AsGuest: Story = {
  name: 'ゲスト',
  args: {
    today: '2026-03-17',
    session: {
      ...storySession,
      participants: storySession.participants.map((participant) => ({
        ...participant,
        characterSheetUrl: null,
      })),
    },
    timeline: mockTimeline,
    userRole: 'guest',
    currentUserId: null,
  },
};

/**
 * 参加者0人、タイムライン0件、リンク0件の空状態。
 */
export const Empty: Story = {
  name: '空',
  args: {
    today: '2026-03-17',
    session: emptySession,
    timeline: [],
    channelTemplate: mockSelectableTemplate,
    userRole: 'manager',
    canAssignPlayerSlots: true,
    currentUserId: '01HKEEPER00000000000000001',
  },
};

const confirmedEvent = (date: string, description: string): TimelineEvent => ({
  type: 'date_confirmed',
  date,
  description,
});

/** 準備中フェーズ。日程確定済み。 */
export const Preparation: Story = {
  name: '準備中',
  args: {
    today: '2026-12-02',
    session: {
      ...preparationSession,
      creator: storySession.creator,
      participants: storySession.participants,
      scheduleDate: '2026-12-06T11:00:00Z',
      scheduleTimeBlocks: [
        {
          gameScheduleTimeBlockId: '01HDATE0000000000000000001',
          startAt: '2026-12-06T11:00:00Z',
          endAt: '2026-12-06T15:00:00Z',
        },
      ],
    },
    timeline: [
      confirmedEvent('2026-11-20T10:00:00Z', '日程を12月6日（日）20:00に確定'),
      ...mockTimeline,
    ],
    channelTemplate: mockSelectableTemplate,
    userRole: 'manager',
    canAssignPlayerSlots: true,
    currentUserId: '01HKEEPER00000000000000001',
  },
};

/** 複数日に分かれる確定日程をページ全体で確認する。 */
export const MultipleDates: Story = {
  name: '複数日程',
  args: {
    today: '2026-11-09',
    session: {
      ...preparationSession,
      creator: storySession.creator,
      participants: storySession.participants,
      scheduleDate: '2026-11-08T11:00:00Z',
      scheduleTimeBlocks: [
        {
          gameScheduleTimeBlockId: '01HDATE0000000000000000002',
          startAt: '2026-11-08T11:00:00Z',
          endAt: '2026-11-08T14:00:00Z',
        },
        {
          gameScheduleTimeBlockId: '01HDATE0000000000000000003',
          startAt: '2026-11-10T11:00:00Z',
          endAt: '2026-11-10T14:00:00Z',
        },
      ],
    },
    timeline: [
      confirmedEvent('2026-11-02T10:00:00Z', '日程を11月8日（日）20:00に確定'),
      ...mockTimeline,
    ],
    channelTemplate: mockSelectableTemplate,
    userRole: 'manager',
    canAssignPlayerSlots: true,
    currentUserId: '01HKEEPER00000000000000001',
  },
};

/**
 * セッション進行中フェーズ。
 */
export const InProgress: Story = {
  name: '開催中',
  args: {
    today: '2026-03-17',
    session: {
      ...inProgressSession,
      creator: storySession.creator,
      participants: storySession.participants,
    },
    timeline: [
      confirmedEvent('2026-03-10T10:00:00Z', '日程を3月20日（金）23:00に確定'),
      ...mockTimeline,
    ],
    channelTemplate: mockCreatedTemplate,
    userRole: 'manager',
    canAssignPlayerSlots: true,
    currentUserId: '01HKEEPER00000000000000001',
  },
};

/**
 * 完了フェーズ。完了メモあり。
 */
export const Completed: Story = {
  name: '完了',
  args: {
    today: '2026-03-17',
    session: {
      ...completedSession,
      creator: storySession.creator,
      participants: storySession.participants,
    },
    timeline: [
      {
        type: 'completed',
        date: '2026-03-20T18:00:00Z',
        description: 'セッションを完了',
      },
      confirmedEvent('2026-03-10T10:00:00Z', '日程を3月20日（金）23:00に確定'),
      ...mockTimeline,
    ],
    channelTemplate: mockCreatedTemplate,
    userRole: 'manager',
    canAssignPlayerSlots: true,
    currentUserId: '01HKEEPER00000000000000001',
  },
};

/**
 * キャンセルフェーズ。キャンセル理由あり。
 */
export const Cancelled: Story = {
  name: '中止',
  args: {
    today: '2026-03-17',
    session: {
      ...cancelledSession,
      creator: storySession.creator,
      participants: storySession.participants,
    },
    timeline: mockTimeline,
    userRole: 'manager',
    canAssignPlayerSlots: true,
    currentUserId: '01HKEEPER00000000000000001',
  },
};
