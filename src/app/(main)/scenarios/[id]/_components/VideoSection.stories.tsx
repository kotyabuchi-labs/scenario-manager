import { expect, screen, userEvent, within } from 'storybook/test';

import { registrableSessionFixtures } from './ScenarioDetailPanel/fixtures';
import { VideoSection } from './VideoSection';

import type { Meta, StoryObj } from '@storybook/react';
import type { VideoLinkWithSession } from '../interface';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/VideoSection',
  component: VideoSection,
  parameters: {
    layout: 'padded',
  },
  args: {
    headingId: 'video-section-story-heading',
    videos: [],
    scenarioId: '01K0000000000000000000SCN1',
    scenarioName: '深海より還る声',
    registrableSessions: [],
  },
  render: (args, { id }) => {
    const headingId = `${args.headingId}-${id}`;
    return (
      <section aria-labelledby={headingId}>
        <VideoSection {...args} headingId={headingId} />
      </section>
    );
  },
} satisfies Meta<typeof VideoSection>;

export default meta;
type Story = StoryObj<typeof meta>;

// モックデータ
const mockVideos: VideoLinkWithSession[] = [
  {
    videoLinkId: '01K0000000000000000000VD11',
    title: '【CoC】深海より還る声 前編',
    scenarioId: '01K0000000000000000000SCN1',
    sessionId: 'session-1',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    spoiler: false,
    createdById: 'user-1',
    createdAt: '2024-01-15',
    updatedAt: '2024-01-15',
    session: {
      gameSessionId: 'session-1',
    },
    user: {
      userId: 'user-1',
      userName: 'taro',
      nickname: 'たろう',
    },
  },
  {
    videoLinkId: '01K0000000000000000000VD12',
    title: '【CoC】深海より還る声 後編',
    scenarioId: '01K0000000000000000000SCN1',
    sessionId: 'session-2',
    videoUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    spoiler: true,
    createdById: 'user-2',
    createdAt: '2024-01-10',
    updatedAt: '2024-01-10',
    session: {
      gameSessionId: 'session-2',
    },
    user: {
      userId: 'user-2',
      userName: 'hanako',
      nickname: 'はなこ',
    },
  },
  {
    videoLinkId: '01K0000000000000000000VD13',
    title: '深海卓 感想戦',
    scenarioId: '01K0000000000000000000SCN1',
    sessionId: 'session-3',
    videoUrl: 'https://www.youtube.com/watch?v=9bZkp7q19f0',
    spoiler: false,
    createdById: 'user-3',
    createdAt: '2024-01-05',
    updatedAt: '2024-01-05',
    session: {
      gameSessionId: 'session-3',
    },
    user: {
      userId: 'user-3',
      userName: 'jiro',
      nickname: 'じろう',
    },
  },
  {
    videoLinkId: '01K0000000000000000000VD14',
    title: '深海卓 第1回 録画',
    scenarioId: '01K0000000000000000000SCN1',
    sessionId: 'session-4',
    videoUrl: 'https://www.nicovideo.jp/watch/sm9',
    spoiler: true,
    createdById: 'user-4',
    createdAt: '2024-01-01',
    updatedAt: '2024-01-01',
    session: {
      gameSessionId: 'session-4',
    },
    user: {
      userId: 'user-4',
      userName: 'saburo',
      nickname: 'さぶろう',
    },
  },
];

/**
 * 複数の動画がある状態（ネタバレあり/なし混在）
 */
export const Default: Story = {
  name: '既定',
  args: {
    videos: mockVideos,
  },
};

/**
 * ネタバレなしの動画のみ
 */
export const NoSpoilers: Story = {
  name: 'ネタバレなし',
  args: {
    videos: mockVideos.filter((v) => !v.spoiler),
  },
};

/**
 * 動画が1件のみ
 */
export const SingleVideo: Story = {
  name: '動画1件',
  args: {
    videos: mockVideos.slice(0, 1),
  },
};

/**
 * 登録した人が退会した動画
 */
export const WithdrawnUser: Story = {
  name: '退会した利用者の動画',
  args: {
    videos: mockVideos.slice(0, 1).map((video) => ({ ...video, user: null })),
  },
};

/**
 * 動画がない状態
 */
export const Empty: Story = {
  name: '空',
  args: { videos: [] },
};

/**
 * 多数の動画がある状態
 */
export const ManyVideos: Story = {
  name: '動画が多い',
  args: {
    videos: [
      ...mockVideos,
      {
        videoLinkId: '01K0000000000000000000VD15',
        title: '深海卓 第2回 録画',
        scenarioId: '01K0000000000000000000SCN1',
        sessionId: 'session-5',
        videoUrl: 'https://www.youtube.com/watch?v=kJQP7kiw5Fk',
        spoiler: false,
        createdById: 'user-5',
        createdAt: '2024-01-20',
        updatedAt: '2024-01-20',
        session: { gameSessionId: 'session-5' },
        user: { userId: 'user-5', userName: 'shiro', nickname: 'しろう' },
      },
      {
        videoLinkId: '01K0000000000000000000VD16',
        title: '深海卓 第3回 録画',
        scenarioId: '01K0000000000000000000SCN1',
        sessionId: 'session-6',
        videoUrl: 'https://www.youtube.com/watch?v=fJ9rUzIMcZQ',
        spoiler: false,
        createdById: 'user-6',
        createdAt: '2024-01-21',
        updatedAt: '2024-01-21',
        session: { gameSessionId: 'session-6' },
        user: { userId: 'user-6', userName: 'goro', nickname: 'ごろう' },
      },
    ],
  },
};

const participant = {
  videos: mockVideos,
  currentUserId: 'user-2',
  registrableSessions: registrableSessionFixtures,
};

/** 完了したセッションの関係者で、2件目を自分が登録している */
export const Participant: Story = {
  name: '登録と削除ができる',
  args: participant,
};

export const ParticipantMobile: Story = {
  name: '登録と削除ができる（スマホ）',
  args: participant,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const EmptyRegistrable: Story = {
  name: '空（登録できる）',
  args: { ...participant, videos: [] },
};

export const LoadFailed: Story = {
  name: '読み込みに失敗',
  args: { videos: null },
};

export const LongTitle: Story = {
  name: '長いタイトル',
  args: {
    videos: mockVideos.map((video) => ({
      ...video,
      title: '深海より還る声'.repeat(12),
    })),
  },
};

export const DeleteConfirm: Story = {
  name: '削除の確認',
  args: participant,
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', {
        name: '【CoC】深海より還る声 後編を削除',
      }),
    );
    await expect(
      await screen.findByRole('alertdialog', {
        name: 'プレイ動画を削除しますか？',
      }),
    ).toBeVisible();
  },
};
