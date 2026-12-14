import { createParticipant, createUser } from '../../../__mocks__/sessionMocks';
import { ParticipantsSection } from './ParticipantsSection';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ParticipantsSection',
  component: ParticipantsSection,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <BrowsePanel layout="detail">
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
    creatorUserId: '01HKEEPER00000000000000001',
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
    creatorUserId: '01HKEEPER00000000000000001',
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
    creatorUserId: '01HKEEPER00000000000000001',
    sessionId: '01HSESSION0000000000000001',
    sessionPhase: 'RECRUITING',
  },
};

export const Guest: Story = {
  name: '未ログイン',
  args: { ...Default.args, userRole: 'guest', currentUserId: null },
};
