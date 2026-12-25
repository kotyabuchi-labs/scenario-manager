import { expect, fn, within } from 'storybook/test';

import { SubmitSidebarContent } from './SubmitSidebarContent';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { Meta, StoryObj } from '@storybook/react';
import type {
  AvailabilityTimeBlockWithUser,
  ScheduleMember,
} from '../../interface';

const selectedDate = new Date('2026-12-12T00:00+09:00');
const savedAt = new Date('2026-12-01T12:00+09:00').toISOString();

const members: ScheduleMember[] = [
  {
    userId: 'host',
    userName: '佐藤',
    image: '/storybook/avatar-haruka.jpg',
    participantType: 'KEEPER',
    isHost: true,
    isCurrentUser: false,
    hasSubmitted: true,
    isRequired: true,
  },
  {
    userId: 'player',
    userName: '田中',
    participantType: 'PLAYER',
    isHost: false,
    isCurrentUser: false,
    hasSubmitted: true,
    isRequired: true,
  },
  {
    userId: 'spectator',
    userName: '鈴木',
    participantType: 'SPECTATOR',
    isHost: false,
    isCurrentUser: false,
    hasSubmitted: false,
    isRequired: false,
  },
];

const otherUserTimeBlocks: AvailabilityTimeBlockWithUser[] = [
  {
    availabilityTimeBlockId: 'host-availability',
    sessionId: 'session',
    userId: 'host',
    userName: '佐藤',
    participantType: 'KEEPER',
    isHost: true,
    startAt: new Date('2026-12-12T21:00+09:00').toISOString(),
    endAt: new Date('2026-12-13T01:00+09:00').toISOString(),
    createdAt: savedAt,
    updatedAt: savedAt,
  },
  {
    availabilityTimeBlockId: 'player-availability',
    sessionId: 'session',
    userId: 'player',
    userName: '田中',
    participantType: 'PLAYER',
    isHost: false,
    startAt: new Date('2026-12-13T12:00+09:00').toISOString(),
    endAt: new Date('2026-12-13T15:00+09:00').toISOString(),
    createdAt: savedAt,
    updatedAt: savedAt,
  },
];

const meta = {
  title: 'Pages/Sessions/スケジュールの提出/Components/SubmitSidebarContent',
  component: SubmitSidebarContent,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <BrowsePanel>
        <Story />
      </BrowsePanel>
    ),
  ],
  args: {
    selectedDate,
    members,
    myTimeBlocks: [],
    otherUserTimeBlocks,
    withdrawnMembers: [],
    onClickTimeBlock: fn(() => ({ ok: true as const })),
  },
} satisfies Meta<typeof SubmitSidebarContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Copied: Story = {
  name: 'コピー済み',
  args: {
    myTimeBlocks: otherUserTimeBlocks.slice(0, 1),
  },
  play: async ({ canvasElement }) => {
    const slots = within(canvasElement).getByRole('group', { name: '佐藤' });
    await expect(
      within(slots).getByRole('button', { name: /21:00.*翌01:00/ }),
    ).toHaveAttribute('aria-pressed', 'true');
  },
};

export const WithWithdrawnMember: Story = {
  name: '辞退した人がいる',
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
            startAt: new Date('2026-12-12T19:00+09:00').toISOString(),
            endAt: new Date('2026-12-12T22:00+09:00').toISOString(),
            createdAt: savedAt,
            updatedAt: savedAt,
          },
        ],
      },
    ],
  },
};

export const Empty: Story = {
  name: '空',
  args: {
    members: [],
    otherUserTimeBlocks: [],
  },
};
