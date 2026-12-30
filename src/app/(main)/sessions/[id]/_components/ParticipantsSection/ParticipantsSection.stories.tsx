import { fn, mocked } from 'storybook/test';

import { createParticipant, createUser } from '../../../__mocks__/sessionMocks';
import {
  requestCharacterSheetsAction,
  savePlayerSlotsAction,
} from '../../actions';
import { PLAYER_SLOTS_FAILED_MESSAGE } from '../../messages';
import { ParticipantsSection } from './ParticipantsSection';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ParticipantsSection',
  component: ParticipantsSection,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <BrowsePanel layout="detail">
        <SystemMessage />
        <Story />
      </BrowsePanel>
    ),
  ],
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions/story' } },
  },
} satisfies Meta<typeof ParticipantsSection>;

export default meta;

type Story = StoryObj<typeof meta>;

const mockParticipants = [
  createParticipant({
    userId: '01HKEEPER00000000000000001',
    participantType: 'KEEPER',
    participantStatus: 'CONFIRMED',
    user: createUser({
      userId: '01HKEEPER00000000000000001',
      userName: 'GM太郎',
      nickname: 'GM太郎',
      image: '/storybook/avatar-haruka.jpg',
    }),
  }),
  createParticipant({
    userId: '01HPLAYER000000000000000001',
    participantType: 'PLAYER',
    participantStatus: 'CONFIRMED',
    user: createUser({
      userId: '01HPLAYER000000000000000001',
      userName: 'プレイヤーA',
      nickname: 'プレイヤーA',
    }),
  }),
  createParticipant({
    userId: '01HPLAYER000000000000000002',
    participantType: 'PLAYER',
    participantStatus: 'PENDING',
    user: createUser({
      userId: '01HPLAYER000000000000000002',
      userName: 'プレイヤーB',
      nickname: 'プレイヤーB',
    }),
  }),
];

/**
 * managerロール、確定したキーパー・プレイヤーと空き枠
 */
export const Default: Story = {
  name: '既定',
  args: {
    participants: mockParticipants,
    userRole: 'manager',
    currentUserId: '01HKEEPER00000000000000001',
    maxPlayer: 4,
    fullSeatLabel: null,
    onEditCapacity: fn(),
    remainingSeatCount: 3,
    canAssignPlayerSlots: false,
    creatorUserId: '01HKEEPER00000000000000001',
    keeperUserId: '01HKEEPER00000000000000001',
    sessionId: '01HSESSION0000000000000001',
    sessionPhase: 'RECRUITING',
  },
};

/**
 * participantロールで表示（申請管理ボタンなし）
 */
export const AsParticipant: Story = {
  name: '参加者',
  args: {
    participants: mockParticipants,
    userRole: 'participant',
    currentUserId: '01HPLAYER000000000000000001',
    maxPlayer: 4,
    fullSeatLabel: null,
    onEditCapacity: fn(),
    remainingSeatCount: 3,
    canAssignPlayerSlots: false,
    creatorUserId: '01HKEEPER00000000000000001',
    keeperUserId: '01HKEEPER00000000000000001',
    sessionId: '01HSESSION0000000000000001',
    sessionPhase: 'RECRUITING',
  },
};

/**
 * 参加者が0件の空状態
 */
export const Empty: Story = {
  name: '空',
  args: {
    participants: [],
    userRole: 'manager',
    currentUserId: '01HKEEPER00000000000000001',
    maxPlayer: 0,
    fullSeatLabel: null,
    onEditCapacity: fn(),
    remainingSeatCount: 3,
    canAssignPlayerSlots: false,
    creatorUserId: '01HKEEPER00000000000000001',
    keeperUserId: '01HKEEPER00000000000000001',
    sessionId: '01HSESSION0000000000000001',
    sessionPhase: 'RECRUITING',
  },
};

export const Guest: Story = {
  name: '未ログイン',
  args: { ...Default.args, userRole: 'guest', currentUserId: null },
};

/**
 * 確定したプレイヤー全員がキャラシを登録済み（登録を促すボタンは押せない）
 */
export const AllSheetsRegistered: Story = {
  name: 'キャラシ登録済み',
  args: {
    ...Default.args,
    participants: mockParticipants.map((participant) =>
      participant.participantType === 'PLAYER'
        ? {
            ...participant,
            characterSheetUrl: 'https://example.com/sheet',
            hasCharacterSheet: true,
          }
        : participant,
    ),
  },
};

/**
 * 今日すでにキャラシの登録を促した（押すと「今日はもう送りました」）
 */
export const RemindAlreadySent: Story = {
  name: 'キャラシの依頼済み',
  args: Default.args,
  beforeEach: () => {
    mocked(requestCharacterSheetsAction).mockResolvedValue(
      ok({ status: 'ALREADY_REQUESTED_TODAY' }),
    );
  },
};

/**
 * キャラシの登録を促す操作が失敗する
 */
export const RemindFailed: Story = {
  name: 'キャラシの依頼の失敗',
  args: Default.args,
  beforeEach: () => {
    mocked(requestCharacterSheetsAction).mockResolvedValue(
      err({ message: 'キャラシの登録を促せませんでした' }),
    );
  },
};

const createPlayer = (
  userId: string,
  name: string,
  playerSlot: number | null,
) =>
  createParticipant({
    userId,
    participantType: 'PLAYER',
    playerSlot,
    user: createUser({ userId, userName: name, nickname: name }),
  });

const slottedParticipants = [
  ...mockParticipants.slice(0, 1),
  createPlayer('01HPLAYER000000000000000001', '雨宮', 2),
  createPlayer('01HPLAYER000000000000000002', 'kuro', 1),
  createPlayer('01HPLAYER000000000000000003', '潮見', null),
];

/**
 * GM がプレイヤーごとの PC 番号を選ぶ。選ぶとすぐに保存し、同じ番号を2人に選ぶとエラーになる
 */
export const PlayerSlots: Story = {
  name: 'PC番号の割り当て',
  args: {
    ...Default.args,
    participants: slottedParticipants,
    remainingSeatCount: 1,
    canAssignPlayerSlots: true,
  },
};

export const MobilePlayerSlots: Story = {
  ...PlayerSlots,
  name: 'PC番号の割り当て（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/** 番号の保存に失敗し、最後に保存した番号に戻る */
export const PlayerSlotsFailed: Story = {
  ...PlayerSlots,
  name: 'PC番号の保存の失敗',
  beforeEach: () => {
    mocked(savePlayerSlotsAction).mockResolvedValue(
      err({ message: PLAYER_SLOTS_FAILED_MESSAGE }),
    );
  },
};

/** 終わったセッションでは、番号を文字で出す */
export const PlayerSlotsEnded: Story = {
  name: 'PC番号（完了）',
  args: { ...PlayerSlots.args, sessionPhase: 'COMPLETED' },
};

/** 番号を割り当てられたプレイヤーには、自分の番号だけが届く */
export const OwnPlayerSlot: Story = {
  name: '自分のPC番号',
  args: {
    ...PlayerSlots.args,
    participants: slottedParticipants.map((participant) =>
      participant.userId === '01HPLAYER000000000000000001'
        ? participant
        : { ...participant, playerSlot: null },
    ),
    userRole: 'participant',
    currentUserId: '01HPLAYER000000000000000001',
    canAssignPlayerSlots: false,
  },
};
