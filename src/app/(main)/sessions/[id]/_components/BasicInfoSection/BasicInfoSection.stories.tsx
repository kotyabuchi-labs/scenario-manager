import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { createScenarioSystem } from '../../../__mocks__/sessionMocks';
import { BASIC_INFO_CONFLICT_MESSAGE } from '../../messages';
import { BasicInfoSection } from './BasicInfoSection';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { ParticipantWithUser, SessionDetail } from '../../../interface';
import type { updateBasicInfoAction } from '../../actions';

const meta = {
  title: 'Pages/Sessions/詳細/Components/BasicInfoSection',
  component: BasicInfoSection,
  tags: ['autodocs'],
  args: {
    onUpdate: fn<typeof updateBasicInfoAction>(async () => ok(undefined)),
  },
} satisfies Meta<typeof BasicInfoSection>;

export default meta;

type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

const mockKeeper = {
  userId: '01HKEEPER00000000000000001',
  userName: 'GM太郎',
};

const mockCreator = {
  userId: '01HCREATOR0000000000000001',
  userName: '作成者花子',
};

const mockParticipants: ParticipantWithUser[] = [
  {
    sessionId: '01HSESSION0000000000000001',
    userId: '01HKEEPER00000000000000001',
    participantType: 'KEEPER',
    participantStatus: 'CONFIRMED',
    appliedAt: '2026-02-01T10:00:00Z',
    approvedAt: '2026-02-01T10:00:00Z',
    characterSheetUrl: null,
    hasCharacterSheet: false,
    playerSlot: null,
    createdAt: '2026-02-01T10:00:00Z',
    updatedAt: '2026-02-01T10:00:00Z',
    user: {
      userId: '01HKEEPER00000000000000001',
      userName: 'GM太郎',
      nickname: 'GM太郎',
      image: null,
    },
  },
];

const mockSession: SessionDetail = {
  gameSessionId: '01HSESSION0000000000000001',
  sessionName: '深淵の呼び声 - 第1回セッション',
  sessionPhase: 'RECRUITING',
  sessionDescription:
    'クトゥルフ神話TRPGのオンラインセッションです。初心者歓迎！',
  sessionMemo: null,
  scenarioId: '01HSCENARIO000000000000001',
  keeperId: '01HKEEPER00000000000000001',
  organizerId: '01HKEEPER00000000000000001',
  createdById: '01HCREATOR0000000000000001',
  managerIds: ['01HKEEPER00000000000000001', '01HCREATOR0000000000000001'],
  maxParticipantCount: 5,
  remainingSeatCount: 3,
  recruitedPlayerCount: 4,
  scheduledAt: null,
  tools: null,
  completedAt: null,
  isBeginnerFriendly: true,
  visibility: 'PUBLIC',
  createdAt: '2026-02-01T10:00:00Z',
  updatedAt: '2026-02-10T15:00:00Z',
  scenario: {
    scenarioId: '01HSCENARIO000000000000001',
    name: '深淵の呼び声',
    scenarioName: '深淵の呼び声',
    description: '古い洋館を舞台にしたホラーシナリオ',
    author: 'シナリオ作者',
    scenarioSystemId: '01HSYSTEM00000000000000001',
    scenarioImageUrl: null,
    distributeUrl: null,
    minPlayer: 2,
    maxPlayer: 4,
    minPlaytime: 180,
    maxPlaytime: 240,
    sortPlaytimeAsc: 180,
    sortPlaytimeDesc: 240,
    handoutType: 'PUBLIC',
    sourceType: null,
    sourceUrl: null,
    sourceFetchedAt: null,
    createdById: null,
    createdAt: '2026-01-15T00:00:00Z',
    updatedAt: '2026-01-15T00:00:00Z',
    system: {
      systemId: '01HSYSTEM00000000000000001',
      name: 'クトゥルフ神話TRPG',
      color: 'oklch(0.674 0.103 245)',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  } as SessionDetail['scenario'],
  scheduleDate: null,
  scheduleConfirmedAt: null,
  rescheduledAt: null,
  schedulePhase: 'ADJUSTING',
  scheduleTimeBlocks: [],
  participants: mockParticipants,
  links: [],
  keeper: mockKeeper,
  creator: mockCreator,
} as SessionDetail;

const mockSystems = [
  createScenarioSystem({
    systemId: '01HSYSTEM00000000000000001',
    name: 'クトゥルフ神話TRPG',
    color: 'oklch(0.674 0.103 245)',
  }),
  createScenarioSystem({
    systemId: '01HSYSTEM00000000000000002',
    name: 'ダブルクロス',
    color: 'oklch(0.674 0.103 245)',
  }),
];

/**
 * 基本表示（managerビュー、編集ボタンあり）
 */
export const Default: Story = {
  name: '既定',
  args: {
    session: mockSession,
    showEditButton: true,
    systems: mockSystems,
  },
};

/** フォロワーのみの基本情報。 */
export const FollowersOnly: Story = {
  name: 'フォロワーのみ',
  args: {
    ...Default.args,
    session: { ...mockSession, visibility: 'FOLLOWERS_ONLY' },
  },
};

/** URLを知っている人だけの募集。主催者には、メンバーを誘う欄が出る。 */
export const LinkOnly: Story = {
  name: 'URLを知っている人だけ',
  args: {
    ...Default.args,
    session: { ...mockSession, visibility: 'LINK_ONLY' },
  },
};

/** 保存済みの公開範囲を初期値にした編集フォーム。 */
export const Editing: Story = {
  name: '編集中',
  args: { ...FollowersOnly.args },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: '基本情報を編集' }),
    );
  },
};

const pressSave = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole('button', { name: '基本情報を編集' }));
  await userEvent.click(canvas.getByRole('button', { name: '保存' }));
  return canvas;
};

/** 開いている間に、もう1人の主催者が先に保存していた。 */
export const Conflicted: Story = {
  name: 'ほかの人が先に編集',
  args: {
    ...Default.args,
    onUpdate: fn<typeof updateBasicInfoAction>(async () =>
      err({ message: BASIC_INFO_CONFLICT_MESSAGE }),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = await pressSave(canvasElement);
    await expect(
      await canvas.findByRole('button', { name: '最新の内容を読み込む' }),
    ).toBeVisible();
  },
};

export const MobileConflicted: Story = {
  ...Conflicted,
  name: 'ほかの人が先に編集（スマホ）',
  globals: mobile,
};

/** 入力を捨てて、最新の内容を読み込むかを確かめる。 */
export const ReloadConfirm: Story = {
  ...Conflicted,
  name: '最新の内容を読み込む確認',
  play: async ({ canvasElement }) => {
    const canvas = await pressSave(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', { name: '最新の内容を読み込む' }),
    );
    await expect(
      await within(canvasElement.ownerDocument.body).findByRole('alertdialog', {
        name: '変更を保存せずに読み込みますか？',
      }),
    ).toBeVisible();
  },
};

/** 送り直しても応答が届かなかった。 */
export const Unconfirmed: Story = {
  name: '保存の結果が分からない',
  args: {
    ...Default.args,
    onUpdate: fn<typeof updateBasicInfoAction>(() =>
      Promise.reject(new TypeError('Failed to fetch')),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = await pressSave(canvasElement);
    // 裏で送り直してから知らせる
    const message = await canvas.findByText(
      'サーバーに接続できず、基本情報を保存できたか確認できませんでした',
      {},
      { timeout: 10_000 },
    );
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const MobileUnconfirmed: Story = {
  ...Unconfirmed,
  name: '保存の結果が分からない（スマホ）',
  globals: mobile,
};

/**
 * participantビュー（編集ボタンなし）
 */
export const AsParticipant: Story = {
  name: '参加者',
  args: {
    session: mockSession,
    showEditButton: false,
    systems: mockSystems,
  },
};

/**
 * シナリオ未設定の状態
 */
export const WithoutScenario: Story = {
  name: 'シナリオなし',
  args: {
    session: {
      ...mockSession,
      scenario: null,
      scenarioId: null,
    } as SessionDetail,
    showEditButton: true,
    systems: mockSystems,
  },
};
