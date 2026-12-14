import { SessionParticipantCard } from './SessionParticipantCard';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { Meta, StoryObj } from '@storybook/react';
import type { ParticipantWithUser } from '../../../interface';

const baseParticipant: ParticipantWithUser = {
  sessionId: '01HSESSION0000000000000001',
  userId: '01HUSER0000000000000000001',
  participantType: 'PLAYER',
  participantStatus: 'CONFIRMED',
  applicationMessage: null,
  appliedAt: '2026-02-01T10:00:00Z',
  approvedAt: '2026-02-01T10:00:00Z',
  characterSheetUrl: null,
  withdrawalReason: null,
  createdAt: '2026-02-01T10:00:00Z',
  updatedAt: '2026-02-01T10:00:00Z',
  user: {
    userId: '01HUSER0000000000000000001',
    userName: 'sample_user',
    nickname: 'サンプル',
    authUserId: '00000000-0000-4000-8000-000000000011',
    discordAccountId: '123456789',
    discordDmEnabled: false,
    discordDmAnsweredAt: null,
    image: null,
    bio: null,
    favoriteScenarios: null,
    role: 'MEMBER',
    lastloginAt: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
};

type ParticipantOverrides = Partial<Omit<ParticipantWithUser, 'user'>> & {
  user?: Partial<ParticipantWithUser['user']>;
};

const createParticipant = (
  overrides: ParticipantOverrides,
): ParticipantWithUser => {
  const userOverrides = overrides.user ?? {};
  return {
    ...baseParticipant,
    ...overrides,
    user: {
      ...baseParticipant.user,
      ...userOverrides,
    },
  };
};

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionParticipantCard',
  component: SessionParticipantCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
  decorators: [
    (Story) => (
      <BrowsePanel layout="detail">
        <Story />
      </BrowsePanel>
    ),
  ],
  render: (args) => (
    <ul>
      <SessionParticipantCard {...args} />
    </ul>
  ),
  args: {
    sessionId: '01HSESSION0000000000000001',
    isCurrentUser: false,
    isSessionCreator: false,
    participant: baseParticipant,
  },
} satisfies Meta<typeof SessionParticipantCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const CreatorAsKeeper: Story = {
  name: '主催者（GM/KP）',
  args: {
    isSessionCreator: true,
    participant: createParticipant({
      participantType: 'KEEPER',
      userId: '01HKEEPER00000000000000001',
      user: {
        userId: '01HKEEPER00000000000000001',
        userName: 'gm_taro',
        nickname: 'GM太郎',
      },
    }),
  },
};

export const KeeperNotCreator: Story = {
  name: 'KP（主催者ではない）',
  args: {
    isSessionCreator: false,
    participant: createParticipant({
      participantType: 'KEEPER',
      userId: '01HKEEPER00000000000000002',
      user: {
        userId: '01HKEEPER00000000000000002',
        userName: 'kp_guest',
        nickname: 'KP担当',
      },
    }),
  },
};

export const CreatorAsPlayerWithSubmittedCS: Story = {
  name: '主催者（PL）+ キャラシあり',
  args: {
    isSessionCreator: true,
    participant: createParticipant({
      participantType: 'PLAYER',
      characterSheetUrl: 'https://example.com/cs/1',
      userId: '01HPLAYER00000000000000001',
      user: {
        userId: '01HPLAYER00000000000000001',
        userName: 'host_player',
        nickname: '主催PL',
      },
    }),
  },
};

export const CreatorAsPlayerWithoutCS: Story = {
  name: '主催者（PL）・キャラシ未提出',
  args: {
    isManager: true,
    isSessionCreator: true,
    participant: createParticipant({
      participantType: 'PLAYER',
      characterSheetUrl: null,
      userId: '01HPLAYER00000000000000002',
      user: {
        userId: '01HPLAYER00000000000000002',
        userName: 'host_player_no_cs',
        nickname: '主催PL2',
      },
    }),
  },
};

export const PlayerSubmittedCS: Story = {
  name: 'PL（キャラシあり）',
  args: {
    participant: createParticipant({
      participantType: 'PLAYER',
      characterSheetUrl: 'https://example.com/cs/2',
      userId: '01HPLAYER00000000000000003',
      user: {
        userId: '01HPLAYER00000000000000003',
        userName: 'player_a',
        nickname: 'プレイヤーA',
      },
    }),
  },
};

export const PlayerMissingCS: Story = {
  name: 'PL（キャラシ未提出）',
  args: {
    isManager: true,
    participant: createParticipant({
      participantType: 'PLAYER',
      characterSheetUrl: null,
      userId: '01HPLAYER00000000000000004',
      user: {
        userId: '01HPLAYER00000000000000004',
        userName: 'player_b',
        nickname: 'プレイヤーB',
      },
    }),
  },
};

export const Spectator: Story = {
  name: '観戦者',
  args: {
    participant: createParticipant({
      participantType: 'SPECTATOR',
      characterSheetUrl: null,
      userId: '01HSPECTATOR0000000000001',
      user: {
        userId: '01HSPECTATOR0000000000001',
        userName: 'spectator_1',
        nickname: '観戦者',
      },
    }),
  },
};

export const AsOtherParticipant: Story = {
  name: '他の参加者から見たキャラシなし',
  args: { ...PlayerMissingCS.args, isManager: false },
};

export const AsPlayer: Story = {
  name: '本人のキャラシ登録',
  args: { ...PlayerMissingCS.args, isManager: false, isCurrentUser: true },
};

export const StatusMatrix: Story = {
  name: '表示整理ケース一覧',
  render: () => {
    const cases = [
      {
        label: '主催者（GM/KP）',
        args: CreatorAsKeeper.args,
      },
      {
        label: 'KP（主催者ではない）',
        args: KeeperNotCreator.args,
      },
      {
        label: '主催者（PL）+ キャラシあり',
        args: CreatorAsPlayerWithSubmittedCS.args,
      },
      {
        label: '主催者（PL）・キャラシ未提出',
        args: CreatorAsPlayerWithoutCS.args,
      },
      {
        label: 'PL（キャラシあり）',
        args: PlayerSubmittedCS.args,
      },
      {
        label: 'PL（キャラシ未提出）',
        args: PlayerMissingCS.args,
      },
      {
        label: '他の参加者から見たキャラシなし',
        args: AsOtherParticipant.args,
      },
      {
        label: '本人のキャラシ登録',
        args: AsPlayer.args,
      },
      {
        label: '観戦者',
        args: Spectator.args,
      },
    ];

    return (
      <>
        {cases.map((item) => (
          <div key={item.label}>
            <p>{item.label}</p>
            <ul>
              <SessionParticipantCard {...meta.args} {...item.args} />
            </ul>
          </div>
        ))}
      </>
    );
  },
};
