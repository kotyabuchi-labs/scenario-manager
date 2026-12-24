import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { ApplicationApprovalContent } from './ApplicationApprovalContent';

import type { Meta, StoryObj } from '@storybook/react';
import type { Route } from 'next';
import type {
  ApplicationSessionSummary,
  ApplicationWithUser,
} from '../interface';

// --- モックデータ ---

/** 基本のモック申請者ファクトリ */
const mockApplication = (
  overrides: Partial<ApplicationWithUser> = {},
): ApplicationWithUser => ({
  sessionId: '01HSESSION0000000000000001',
  userId: `01HUSER${String(Math.random()).slice(2, 16)}`,
  participantType: 'PLAYER',
  participantStatus: 'PENDING',
  applicationMessage: '参加希望です！よろしくお願いします。',
  appliedAt: '2026-02-10T12:00:00Z',
  approvedAt: null,
  user: {
    userId: '',
    userName: 'テストユーザー',
    nickname: '',
    image: '',
    bio: '',
  },
  ...overrides,
});

/** PENDING 申請: ユーザーA */
const pendingApplicationA: ApplicationWithUser = mockApplication({
  userId: '01HUSER0000000000000000001',
  applicationMessage: '初心者ですがぜひ参加させてください！',
  appliedAt: '2026-02-10T10:00:00Z',
  user: {
    userId: '01HUSER0000000000000000001',
    userName: 'yamada_taro',
    nickname: '山田太郎',
    image: null,
    bio: 'TRPGを始めて半年の初心者です。',
  },
});

/** PENDING 申請: ユーザーB */
const pendingApplicationB: ApplicationWithUser = mockApplication({
  userId: '01HUSER0000000000000000002',
  applicationMessage: '友人から誘われました。よろしくお願いします！',
  appliedAt: '2026-02-11T14:30:00Z',
  user: {
    userId: '01HUSER0000000000000000002',
    userName: 'suzuki_hanako',
    nickname: 'スズキハナコ',
    image: null,
    bio: null,
  },
});

/** CONFIRMED 申請: ユーザーC */
const confirmedApplicationC: ApplicationWithUser = mockApplication({
  userId: '01HUSER0000000000000000003',
  participantStatus: 'CONFIRMED',
  applicationMessage: 'いつもお世話になっています！',
  appliedAt: '2026-02-08T09:00:00Z',
  approvedAt: '2026-02-09T11:00:00Z',
  user: {
    userId: '01HUSER0000000000000000003',
    userName: 'tanaka_kenji',
    nickname: '田中ケンジ',
    image: null,
    bio: 'クトゥルフ神話TRPGが得意です。',
  },
});

/** CONFIRMED 申請: ユーザーD */
const confirmedApplicationD: ApplicationWithUser = mockApplication({
  userId: '01HUSER0000000000000000004',
  participantStatus: 'CONFIRMED',
  applicationMessage: null,
  appliedAt: '2026-02-07T16:00:00Z',
  approvedAt: '2026-02-08T10:00:00Z',
  user: {
    userId: '01HUSER0000000000000000004',
    userName: 'ito_sakura',
    nickname: '',
    image: '',
    bio: '',
  },
});

/** 多数のPENDING申請用モックデータ */
const manyPendingApplications: ApplicationWithUser[] = [
  pendingApplicationA,
  pendingApplicationB,
  mockApplication({
    userId: '01HUSER0000000000000000005',
    applicationMessage: 'シナリオのファンです！',
    appliedAt: '2026-02-12T08:00:00Z',
    user: {
      userId: '01HUSER0000000000000000005',
      userName: 'kobayashi_ryo',
      nickname: '小林良',
      image: null,
      bio: null,
    },
  }),
  mockApplication({
    userId: '01HUSER0000000000000000006',
    applicationMessage: '経験者です。何でもこなせます。',
    appliedAt: '2026-02-12T10:00:00Z',
    user: {
      userId: '01HUSER0000000000000000006',
      userName: 'nakamura_ai',
      nickname: '中村あい',
      image: null,
      bio: '5年以上のTRPG経験者。',
    },
  }),
  mockApplication({
    userId: '01HUSER0000000000000000007',
    applicationMessage: null,
    appliedAt: '2026-02-13T15:00:00Z',
    user: {
      userId: '01HUSER0000000000000000007',
      userName: 'sato_yuki',
      nickname: 'ゆきち',
      image: null,
      bio: null,
    },
  }),
];

const summary: ApplicationSessionSummary = {
  sessionName: '深淵の呼び声 - 第1回セッション',
  sessionPhase: 'RECRUITING',
  scheduleDate: null,
  maxParticipantCount: 0,
  remainingSeatCount: 0,
  keeper: null,
  scheduleTimeBlocks: [],
};

// --- Meta ---

const meta = {
  title: 'Pages/Sessions/参加申請管理/Components/ApplicationApprovalContent',
  component: ApplicationApprovalContent,
  tags: ['autodocs'],
  args: {
    sessionId: '01HSESSION0000000000000001',
    backHref: '/sessions/01HSESSION0000000000000001' as Route,
    summary,
  },
  decorators: [
    (Story, { parameters }) => (
      <NuqsTestingAdapter
        hasMemory
        searchParams={parameters.searchParams ?? ''}
      >
        <Story />
      </NuqsTestingAdapter>
    ),
  ],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof ApplicationApprovalContent>;

export default meta;

type Story = StoryObj<typeof meta>;

// --- Stories ---

/**
 * デフォルト状態。
 * PENDING 2件 + CONFIRMED 1件の合計3件。
 * 初期表示は承認待ちの2件。
 */
export const Default: Story = {
  name: '既定',
  args: {
    applications: [
      pendingApplicationA,
      pendingApplicationB,
      confirmedApplicationC,
    ],
  },
};

/**
 * 申請0件の空状態。
 * 「この状態の申請はありません」メッセージが表示される。
 */
export const Empty: Story = {
  name: '空',
  args: {
    applications: [],
  },
};

/**
 * 全員承認済み状態。
 * PENDING 0件、CONFIRMED 2件。
 * 承認済みフィルターで2件を表示する。
 */
export const AllConfirmed: Story = {
  name: 'すべて承認済み',
  parameters: { searchParams: '?status=confirmed' },
  args: {
    applications: [confirmedApplicationC, confirmedApplicationD],
  },
};

/**
 * 承認待ち多数の状態。
 * 5件の PENDING 申請が並ぶ。
 * カードグリッドのレイアウト確認に使用する。
 */
export const ManyPending: Story = {
  name: '承認待ちが多い',
  args: {
    applications: manyPendingApplications,
  },
};

/**
 * プレイヤーの席を2 / 4で表示する。
 */
export const WithMaxPlayer: Story = {
  name: '最大人数つき',
  args: {
    summary: { ...summary, maxParticipantCount: 4, remainingSeatCount: 2 },
    applications: [
      pendingApplicationA,
      confirmedApplicationC,
      confirmedApplicationD,
    ],
  },
};

/**
 * 申請8件をまとめて表示する。
 */
export const AllApplications: Story = {
  name: 'すべての申請',
  parameters: { searchParams: '?status=all' },
  args: {
    summary: { ...summary, maxParticipantCount: 10, remainingSeatCount: 8 },
    applications: [
      ...manyPendingApplications,
      confirmedApplicationC,
      confirmedApplicationD,
      mockApplication({
        userId: '01HUSER0000000000000000008',
        applicationMessage: '新しいシステムに興味があります。',
        appliedAt: '2026-02-14T09:00:00Z',
        user: {
          userId: '01HUSER0000000000000000008',
          userName: 'watanabe_ken',
          nickname: '渡辺ケン',
          image: null,
          bio: null,
        },
      }),
    ],
  },
};
