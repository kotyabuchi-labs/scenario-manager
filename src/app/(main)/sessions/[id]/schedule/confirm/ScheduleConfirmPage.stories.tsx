import { useRef } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { MoveTracker } from '../../../../../../../.storybook/components/MoveTracker';
import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../../../.storybook/components/PageStoryFrame';
import { ScheduleConfirmContent } from './_components/ScheduleConfirmContent';

import { resolveSessionDetailReturnTo } from '@/app/(main)/sessions/routeState';
import { buildScheduleMembers } from '@/lib/availability/scheduleMembers';
import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type {
  AvailabilityTimeBlockInput,
  AvailabilityWorkspaceData,
  RecommendationGroup,
  RecommendationItem,
} from '../availability/interface';

const sessionId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const hostUserId = pageStoryUser.userId;
const playerId = 'player';
const spectatorId = 'spectator';
// 過ぎた日時は選べないので、ストーリーを閲覧する時点より先の日付を使う。
const storyYear = new Date().getFullYear() + 1;
const submittedAt = `${storyYear}-11-01T10:00:00+09:00`;
const MIN_PLAYTIME_MINUTES = 240;

/** 12月の日本時間で時間帯を作る。 */
const timeBlock = (day: number, startHour: number, endHour: number) => ({
  startAt: new Date(Date.UTC(storyYear, 11, day, startHour - 9)).toISOString(),
  endAt: new Date(Date.UTC(storyYear, 11, day, endHour - 9)).toISOString(),
});
const firstBlock = timeBlock(7, 19, 22);
const secondBlock = timeBlock(9, 21, 25);
const overlappingBlock = timeBlock(7, 20, 23);

const availabilityBlock = (
  userId: string,
  time: AvailabilityTimeBlockInput,
) => ({
  ...time,
  userId,
  sessionId,
  availabilityTimeBlockId: `${userId}-${time.startAt}`,
  createdAt: submittedAt,
  updatedAt: submittedAt,
});

const makeWorkspaceData = ({
  withSubmissions = true,
  spectatorSubmitted = true,
  selectedBlocks = [],
}: {
  withSubmissions?: boolean;
  spectatorSubmitted?: boolean;
  selectedBlocks?: AvailabilityTimeBlockInput[];
} = {}): AvailabilityWorkspaceData => {
  const submittedUserIds = new Set<string>();
  if (withSubmissions) {
    submittedUserIds.add(hostUserId);
    submittedUserIds.add(playerId);
    if (spectatorSubmitted) submittedUserIds.add(spectatorId);
  }

  return {
    sessionId,
    sessionName: '深海卓 第2回',
    minPlaytimeMinutes: MIN_PLAYTIME_MINUTES,
    isRescheduling: false,
    currentUserId: hostUserId,
    members: buildScheduleMembers({
      participants: [
        { user_id: playerId, participant_type: 'PLAYER' },
        { user_id: spectatorId, participant_type: 'SPECTATOR' },
      ],
      session: { created_by_id: hostUserId, manager_ids: [hostUserId] },
      userNames: new Map([
        [hostUserId, 'あき'],
        [playerId, 'みな'],
        [spectatorId, 'かい'],
      ]),
      submittedUserIds,
      currentUserId: hostUserId,
    }),
    myAvailabilityTimeBlocks: withSubmissions
      ? [firstBlock, secondBlock].map((time) =>
          availabilityBlock(hostUserId, time),
        )
      : [],
    myLastSubmittedAt: withSubmissions ? submittedAt : null,
    otherUserAvailabilityTimeBlocks: [
      ...(withSubmissions
        ? [firstBlock, secondBlock].map((time) => ({
            ...availabilityBlock(playerId, time),
            userName: 'みな',
            participantType: 'PLAYER' as const,
            isHost: false,
          }))
        : []),
      ...(submittedUserIds.has(spectatorId)
        ? [
            {
              ...availabilityBlock(spectatorId, firstBlock),
              userName: 'かい',
              participantType: 'SPECTATOR' as const,
              isHost: false,
            },
          ]
        : []),
    ],
    withdrawnMembers: [],
    confirmedScheduleTimeBlocks: selectedBlocks.map((time, index) => ({
      startAt: time.startAt.replace('.000Z', '+00:00'),
      endAt: time.endAt.replace('.000Z', '+00:00'),
      sessionId,
      gameScheduleTimeBlockId: `confirmed-${index}`,
      blockOrder: index + 1,
      createdAt: submittedAt,
      updatedAt: submittedAt,
      createdBy: hostUserId,
    })),
  };
};

const recommendation = (
  recommendationId: string,
  timeBlocks: AvailabilityTimeBlockInput[],
  totalMinutes: number,
  coveredSpectators: number,
  reasonLabels: string[],
): RecommendationItem => ({
  recommendationId,
  group: coveredSpectators === 1 ? 'all_users' : 'required_users_only',
  kind: timeBlocks.length > 1 ? 'combo' : 'single',
  timeBlocks,
  totalMinutes,
  meetsMinPlaytime: totalMinutes >= MIN_PLAYTIME_MINUTES,
  coverage: {
    coveredRequiredUsers: 2,
    totalRequiredUsers: 2,
    coveredSpectators,
    totalSpectators: 1,
  },
  reasonLabels,
  rankingScore: {
    priorityBucket: 0,
    durationMinutes: totalMinutes,
    compactnessScore: 0,
  },
});

const first = recommendation('first', [firstBlock], 180, 1, [
  '全ユーザー参加可',
  '共通3時間',
]);
const second = recommendation('second', [secondBlock], 240, 0, [
  '必須参加者が参加可',
  '日跨ぎ',
]);
const combo = recommendation('combo', [firstBlock, secondBlock], 420, 0, [
  '最低時間達成',
  '2日間',
]);
const overlap = recommendation('overlap', [overlappingBlock], 180, 0, [
  '重複する候補',
]);

const allUsersGroup = {
  group: 'all_users',
  title: '全ユーザー参加できる候補',
  items: [first],
} satisfies RecommendationGroup;
const requiredUsersGroup = {
  group: 'required_users_only',
  title: '観戦者を除けば参加できる候補',
  note: 'ここから下は観戦者が参加できない候補です',
  items: [second, combo],
} satisfies RecommendationGroup;
const belowMinimumWorkspaceData = makeWorkspaceData({
  selectedBlocks: [firstBlock],
});

const meta = {
  title: 'Pages/Sessions/日程の確定',
  component: ScheduleConfirmContent,
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/sessions/${sessionId}/schedule/confirm` },
    },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story) => (
      <PageStoryFrame>
        <Story />
      </PageStoryFrame>
    ),
  ],
  args: {
    workspaceData: makeWorkspaceData(),
    recommendationGroups: [allUsersGroup, requiredUsersGroup],
    cancelHref: resolveSessionDetailReturnTo(undefined, sessionId),
    onConfirmTimeBlocks: fn(() => ok([])),
  },
} satisfies Meta<typeof ScheduleConfirmContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

/** 保存を拒否しても選択中の日程が残り、再試行できる状態。 */
export const ConfirmSaveError: Story = {
  args: {
    workspaceData: makeWorkspaceData({
      withSubmissions: false,
      selectedBlocks: [
        {
          startAt: `${storyYear}-03-01T03:00:00.000Z`,
          endAt: `${storyYear}-03-01T06:00:00.000Z`,
        },
      ],
    }),
    recommendationGroups: [],
  },
  render: function Render(args) {
    const attempts = useRef(0);

    return (
      <ScheduleConfirmContent
        {...args}
        onConfirmTimeBlocks={() => {
          attempts.current += 1;
          return err({
            message: `保存に失敗しました（${attempts.current}回目）`,
          });
        }}
      />
    );
  },
};

export const NoCandidates: Story = {
  name: '候補なし',
  args: {
    workspaceData: makeWorkspaceData({ withSubmissions: false }),
    recommendationGroups: [],
  },
};

export const Selected: Story = {
  name: '選択中',
  args: {
    workspaceData: makeWorkspaceData({
      selectedBlocks: [firstBlock, secondBlock],
    }),
  },
};

export const BelowMinimum: Story = {
  name: '最少人数未満',
  args: { workspaceData: belowMinimumWorkspaceData },
};

export const OverlapError: Story = {
  name: '重複のエラー',
  args: {
    workspaceData: belowMinimumWorkspaceData,
    recommendationGroups: [
      allUsersGroup,
      { ...requiredUsersGroup, items: [overlap] },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = within(canvas.getByRole('region', { name: 'おすすめ候補' }));
    await userEvent.click(list.getByRole('button', { name: /重複する候補/ }));
    await expect(list.getByRole('alert')).toHaveTextContent(
      '選択中の日程と時間が重複',
    );
  },
};

export const NotSubmitted: Story = {
  name: '未提出',
  args: {
    workspaceData: makeWorkspaceData({ spectatorSubmitted: false }),
    recommendationGroups: [requiredUsersGroup],
  },
};

/** 変更を保存しないまま離れようとすると、確認が出る。 */
export const Leaving: Story = {
  name: '保存せずに離れる',
  decorators: [
    (Story) => (
      <MoveTracker>
        <Story />
      </MoveTracker>
    ),
  ],
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
