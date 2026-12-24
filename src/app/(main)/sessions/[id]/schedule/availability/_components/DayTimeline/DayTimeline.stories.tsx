import { DayTimeline } from './index';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScheduleMember } from '../../interface';
import type { DayTimelineProps } from './index';

const keeper: ScheduleMember = {
  userId: 'keeper',
  userName: '佐藤',
  participantType: 'KEEPER',
  isHost: true,
  isCurrentUser: true,
  hasSubmitted: true,
  isRequired: true,
};

const player: ScheduleMember = {
  userId: 'player',
  userName: '田中',
  participantType: 'PLAYER',
  isHost: false,
  isCurrentUser: false,
  hasSubmitted: true,
  isRequired: true,
};

const spectator: ScheduleMember = {
  userId: 'spectator',
  userName: '鈴木',
  participantType: 'SPECTATOR',
  isHost: false,
  isCurrentUser: false,
  hasSubmitted: true,
  isRequired: false,
};

const block = (
  { userId }: ScheduleMember,
  start: string,
  end: string,
): DayTimelineProps['blocks'][number] => ({
  userId,
  startAt: `2026-12-12T${start}:00+09:00`,
  endAt: `2026-12-12T${end}:00+09:00`,
});

const overlappingBlocks = [
  block(keeper, '19:00', '23:00'),
  block(player, '20:00', '23:30'),
];

const meta = {
  title: 'Pages/Sessions/日程の確定/Components/DayTimeline',
  component: DayTimeline,
  args: {
    date: new Date('2026-12-12T00:00+09:00'),
    members: [keeper, player],
    blocks: overlappingBlocks,
    withdrawnMembers: [],
  },
} satisfies Meta<typeof DayTimeline>;

export default meta;

type Story = StoryObj<typeof meta>;

export const CommonAvailability: Story = {
  name: '全員がそろう日',
};

export const NoCommonAvailability: Story = {
  name: '全員がそろわない日',
  args: {
    blocks: [block(keeper, '19:00', '23:00')],
  },
};

export const WithUnsubmittedMember: Story = {
  name: '未提出がいる日',
  args: {
    members: [keeper, { ...player, hasSubmitted: false }],
    blocks: [block(keeper, '19:00', '23:00')],
  },
};

export const WithoutRequiredMembers: Story = {
  name: '必須参加者がいない日',
  args: {
    members: [spectator],
    blocks: [block(spectator, '18:00', '20:00')],
  },
};

export const WithSpectator: Story = {
  name: '観戦者がいる日',
  args: {
    members: [keeper, player, spectator],
    blocks: [...overlappingBlocks, block(spectator, '18:00', '20:00')],
  },
};

export const WithWithdrawnMember: Story = {
  name: '辞退した人がいる日',
  args: {
    withdrawnMembers: [
      {
        userId: 'withdrawn',
        userName: '高橋',
        image: null,
        timeBlocks: [
          {
            availabilityTimeBlockId: 'withdrawn-availability',
            sessionId: 'session',
            userId: 'withdrawn',
            startAt: '2026-12-12T18:00+09:00',
            endAt: '2026-12-12T21:00+09:00',
            createdAt: '2026-12-01T12:00+09:00',
            updatedAt: '2026-12-01T12:00+09:00',
          },
        ],
      },
    ],
  },
};

export const ExpandedWindow: Story = {
  name: '範囲が広がる日',
  args: {
    blocks: [
      block(keeper, '09:30', '12:00'),
      ...overlappingBlocks,
      {
        userId: player.userId,
        startAt: '2026-12-12T23:30+09:00',
        endAt: '2026-12-13T05:30+09:00',
      },
    ],
  },
};
