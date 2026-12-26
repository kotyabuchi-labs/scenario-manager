import { addDays, addHours, startOfDay, subMonths } from 'date-fns';
import { expect, fn, userEvent, within } from 'storybook/test';

import { MoveTracker } from '../../../../../../../.storybook/components/MoveTracker';
import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../../../.storybook/components/PageStoryFrame';
import { SubmitAvailabilityPageContent } from './_components/SubmitAvailabilityPageContent';

import { resolveSessionDetailReturnTo } from '@/app/(main)/sessions/routeState';
import { buildScheduleMembers } from '@/lib/availability/scheduleMembers';
import { jst } from '@/lib/jst';
import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type {
  AvailabilityTimeBlockInput,
  AvailabilityTimeBlockRow,
  AvailabilityWorkspaceData,
} from './interface';

const SESSION_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const CURRENT_USER_ID = '01HPLAYER00000000000000001';
const HOST_USER_ID = '01HKEEPER00000000000000001';
const sessionHref = resolveSessionDetailReturnTo(undefined, SESSION_ID);
// 実際の画面はユーザーの画像を足して返す（adapter.ts）。一部は画像なしの代わりの絵で見せる
const memberImages = new Map([
  [CURRENT_USER_ID, '/storybook/avatar-ren.jpg'],
  [HOST_USER_ID, '/storybook/avatar-haruka.jpg'],
]);

// ストーリーを閲覧する時点より先の日付を使う。
const firstDay = new Date(`${new Date().getFullYear() + 1}-03-01T00:00+09:00`);

const atHour = (day: Date, hours: number) =>
  addHours(startOfDay(day, jst), hours).toISOString();

const makeRow = (
  timeBlock: AvailabilityTimeBlockInput,
  userId: string,
  updatedAt: string,
  availabilityTimeBlockId: string,
): AvailabilityTimeBlockRow => ({
  ...timeBlock,
  availabilityTimeBlockId,
  sessionId: SESSION_ID,
  userId,
  createdAt: updatedAt,
  updatedAt,
});

const buildWorkspaceData = (
  day: Date,
  hasSubmitted: boolean,
): AvailabilityWorkspaceData => {
  const submittedAt = atHour(subMonths(day, 1), 10);
  const midday = { startAt: atHour(day, 12), endAt: atHour(day, 15) };
  const myAvailabilityTimeBlocks = hasSubmitted
    ? [makeRow(midday, CURRENT_USER_ID, submittedAt, 'mine')]
    : [];
  const otherUserAvailabilityTimeBlocks = [
    {
      ...makeRow(midday, HOST_USER_ID, submittedAt, 'host'),
      userName: 'GM 佐藤',
      participantType: 'KEEPER',
      isHost: true,
    },
    {
      ...makeRow(
        { startAt: atHour(day, 18), endAt: atHour(day, 22) },
        '01HPLAYER00000000000000002',
        submittedAt,
        'other-player',
      ),
      userName: 'PL 田中',
      participantType: 'PLAYER',
      isHost: false,
    },
    {
      ...makeRow(
        {
          startAt: atHour(addDays(day, 1), 21),
          endAt: atHour(addDays(day, 2), 1),
        },
        '01HPLAYER00000000000000003',
        submittedAt,
        'overnight-player',
      ),
      userName: 'PL 高橋',
      participantType: 'PLAYER',
      isHost: false,
    },
    {
      ...makeRow(
        { startAt: atHour(day, 12), endAt: atHour(day, 14) },
        '01HSPECTATOR00000000000001',
        submittedAt,
        'spectator',
      ),
      userName: '観戦 鈴木',
      participantType: 'SPECTATOR',
      isHost: false,
    },
  ] satisfies AvailabilityWorkspaceData['otherUserAvailabilityTimeBlocks'];
  const people = [
    { userId: CURRENT_USER_ID, participantType: 'PLAYER', userName: 'PL 山田' },
    ...otherUserAvailabilityTimeBlocks,
  ] as const;

  return {
    sessionId: SESSION_ID,
    sessionName: '雪山密室セッション',
    minPlaytimeMinutes: 360,
    isRescheduling: false,
    currentUserId: CURRENT_USER_ID,
    members: buildScheduleMembers({
      participants: people.map(({ userId, participantType }) => ({
        user_id: userId,
        participant_type: participantType,
      })),
      session: { created_by_id: HOST_USER_ID, manager_ids: [HOST_USER_ID] },
      userNames: new Map(
        people.map(({ userId, userName }) => [userId, userName]),
      ),
      submittedUserIds: new Set(
        [...myAvailabilityTimeBlocks, ...otherUserAvailabilityTimeBlocks].map(
          ({ userId }) => userId,
        ),
      ),
      currentUserId: CURRENT_USER_ID,
    }).map((member) => ({
      ...member,
      image: memberImages.get(member.userId) ?? null,
    })),
    myAvailabilityTimeBlocks,
    myLastSubmittedAt: hasSubmitted ? submittedAt : null,
    otherUserAvailabilityTimeBlocks,
    withdrawnMembers: [],
    confirmedScheduleTimeBlocks: [],
  };
};

type SaveTimeBlocks = NonNullable<
  ComponentProps<typeof SubmitAvailabilityPageContent>['onSaveTimeBlocks']
>;

const workspaceData = buildWorkspaceData(firstDay, true);

const meta = {
  title: 'Pages/Sessions/スケジュールの提出',
  component: SubmitAvailabilityPageContent,
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `${sessionHref}/schedule/availability` },
    },
  },
  decorators: [
    (Story) => (
      <PageStoryFrame
        user={{ ...pageStoryUser, userId: CURRENT_USER_ID, nickname: '山田' }}
      >
        <Story />
      </PageStoryFrame>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  args: {
    workspaceData,
    cancelHref: sessionHref,
    onSaveTimeBlocks: fn<SaveTimeBlocks>((timeBlocks) => {
      const savedAt = new Date().toISOString();
      return ok(
        timeBlocks.map((block, index) =>
          makeRow(block, CURRENT_USER_ID, savedAt, `saved-${index}`),
        ),
      );
    }),
  },
} satisfies Meta<typeof SubmitAvailabilityPageContent>;

export default meta;
type Story = StoryObj<typeof meta>;

const copyOtherTimeBlock = async (canvasElement: HTMLElement) => {
  const sidebar = within(canvasElement).getByRole('complementary', {
    name: '他の人のスケジュール',
  });
  const slots = within(sidebar).getByRole('group', { name: 'PL 田中' });
  await userEvent.click(
    within(slots).getByRole('button', { name: /18:00.*22:00/ }),
  );
};

export const Default: Story = { name: '既定' };

export const Unsubmitted: Story = {
  name: '未提出',
  args: { workspaceData: buildWorkspaceData(new Date(), false) },
};

export const UnsavedChanges: Story = {
  name: '未保存の変更',
  play: async ({ canvasElement }) => {
    await copyOtherTimeBlock(canvasElement);
    await expect(
      await within(canvasElement).findByText('未保存の変更があります'),
    ).toBeVisible();
  },
};

export const SaveFailure: Story = {
  name: '保存失敗',
  args: {
    onSaveTimeBlocks: fn<SaveTimeBlocks>(
      async (_timeBlocks: AvailabilityTimeBlockInput[]) =>
        err({ message: '時間帯を確認してください。' }),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await copyOtherTimeBlock(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /^提出を保存$/ }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'スケジュールを保存できませんでした。時間帯を確認してください。',
    );
  },
};

export const DuplicateError: Story = {
  name: '重複のエラー',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: /^スケジュールを追加$/ }),
    );
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      '既存のスケジュールと時間が重複しています',
    );
  },
};

export const OtherPersonUnsubmitted: Story = {
  name: '他の人が未提出',
  args: {
    workspaceData: {
      ...workspaceData,
      members: [
        ...workspaceData.members,
        {
          userId: '01HPLAYER00000000000000004',
          userName: 'PL 伊藤',
          participantType: 'PLAYER',
          isHost: false,
          isCurrentUser: false,
          isRequired: true,
          hasSubmitted: false,
        },
      ],
    },
  },
};

/** 日程の再調整中。前に提出した時間帯が残っていて、直せる。 */
export const Rescheduling: Story = {
  name: '再調整中',
  args: { workspaceData: { ...workspaceData, isRescheduling: true } },
};

/** 日程の再調整中で、前に提出した時間帯がすべて過ぎている。 */
export const ReschedulingAllPast: Story = {
  name: '再調整中ですべて過ぎたあと',
  args: {
    workspaceData: {
      ...buildWorkspaceData(subMonths(new Date(), 1), true),
      isRescheduling: true,
    },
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

export const MobileRescheduling: Story = {
  ...Rescheduling,
  name: '再調整中（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const MobileReschedulingAllPast: Story = {
  ...ReschedulingAllPast,
  name: '再調整中ですべて過ぎたあと（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
