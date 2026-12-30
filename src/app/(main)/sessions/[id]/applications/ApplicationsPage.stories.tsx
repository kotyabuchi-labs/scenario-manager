import { expect, mocked, screen, userEvent, within } from 'storybook/test';

import { PageStoryFrame } from '../../../../../../.storybook/components/PageStoryFrame';
import { ApplicationApprovalContent } from './_components/ApplicationApprovalContent';
import {
  approveApplicationAction,
  rejectAllApplicationsAction,
} from './actions';
import ApplicationsLoading from './loading';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { Route } from 'next';
import type {
  ApplicationSessionSummary,
  ApplicationWithUser,
} from './interface';

const SESSION_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const APPLICATIONS_PATH = `/sessions/${SESSION_ID}/applications`;

const summary: ApplicationSessionSummary = {
  sessionName: '月蝕の灯台守 新規PL募集',
  sessionPhase: 'RECRUITING',
  scheduleDate: '2026-12-13T05:00:00Z',
  maxParticipantCount: 3,
  remainingSeatCount: 2,
  keeper: null,
  scheduleTimeBlocks: [
    { startAt: '2026-12-13T05:00:00Z', endAt: '2026-12-13T09:00:00Z' },
  ],
};

const application = ({
  id,
  name,
  nickname,
  participantType = 'PLAYER',
  participantStatus = 'PENDING',
  appliedAt,
  message = null,
}: {
  id: string;
  name: string;
  nickname: string;
  participantType?: ApplicationWithUser['participantType'];
  participantStatus?: ApplicationWithUser['participantStatus'];
  appliedAt: string;
  message?: string | null;
}): ApplicationWithUser => ({
  sessionId: SESSION_ID,
  userId: id,
  participantType,
  participantStatus,
  applicationMessage: message,
  appliedAt,
  approvedAt: participantStatus === 'CONFIRMED' ? appliedAt : null,
  user: { userId: id, userName: name, nickname, image: null, bio: null },
});

const applications: ApplicationWithUser[] = [
  application({
    id: '01HUSER0000000000000000001',
    name: 'minato',
    nickname: 'みなと',
    participantStatus: 'CONFIRMED',
    appliedAt: '2026-11-25T12:10:00Z',
  }),
  application({
    id: '01HUSER0000000000000000002',
    name: 'akane',
    nickname: 'あかね',
    appliedAt: '2026-11-28T13:03:00Z',
    message: 'クトゥルフ神話TRPGは初めてですが、ぜひ参加させてください！',
  }),
  application({
    id: '01HUSER0000000000000000003',
    name: 'yuzuki',
    nickname: 'ゆずき',
    appliedAt: '2026-11-27T10:45:00Z',
    message:
      '別のシナリオで探索者を作ったことがあります。当日は14時から入れます。',
  }),
  application({
    id: '01HUSER0000000000000000004',
    name: 'kohaku',
    nickname: 'こはく',
    participantType: 'SPECTATOR',
    appliedAt: '2026-11-29T03:30:00Z',
    message: '勉強のために見学させてください。',
  }),
  application({
    id: '01HUSER0000000000000000005',
    name: 'ren',
    nickname: 'れん',
    appliedAt: '2026-11-25T23:15:00Z',
  }),
];

const meta = {
  title: 'Pages/Sessions/参加申請管理',
  component: ApplicationApprovalContent,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: APPLICATIONS_PATH } },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story, { parameters }) => (
      <PageStoryFrame searchParams={parameters.searchParams ?? ''}>
        <Story />
      </PageStoryFrame>
    ),
  ],
  args: {
    sessionId: SESSION_ID,
    backHref: `/sessions/${SESSION_ID}` as Route,
    summary,
    applications,
  },
} satisfies Meta<typeof ApplicationApprovalContent>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = {
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/** 承認待ちが並び、プレイヤーの席に空きがある。 */
export const Default: Story = { name: '既定' };

/** すべての申請を表示する。 */
export const All: Story = {
  name: 'すべて',
  parameters: { searchParams: '?status=all' },
};

/** プレイヤーの席が埋まっている。観戦の申請だけ承認できる。 */
export const SeatsFull: Story = {
  name: '満席',
  args: { summary: { ...summary, remainingSeatCount: 0 } },
};

/** 完了したセッション。承認待ちが残っていても、承認・拒否はできない。 */
export const Ended: Story = {
  name: '完了',
  args: { summary: { ...summary, sessionPhase: 'COMPLETED' } },
};

/** 募集を締め切ったセッション。残った承認待ちをまとめて拒否できる。 */
export const BulkReject: Story = {
  name: '一括拒否',
  args: { summary: { ...summary, sessionPhase: 'PREPARATION' } },
};

/** 一括拒否に失敗し、申請が一覧に戻ってエラーが出る。 */
export const BulkRejectFailed: Story = {
  ...BulkReject,
  name: '一括拒否失敗',
  beforeEach: () => {
    mocked(rejectAllApplicationsAction).mockResolvedValue(
      err({ message: '承認待ちの申請を拒否できませんでした' }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', { name: '承認待ちをすべて拒否する' }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'すべて拒否する' }),
    );
    await expect(
      await canvas.findByText('承認待ちの申請を拒否できませんでした'),
    ).toBeInTheDocument();
  },
};

/** GM が決まっているセッションに、GM の枠の申請が届いている。 */
export const KeeperReplace: Story = {
  name: 'GM の交代',
  args: {
    summary: {
      ...summary,
      keeper: {
        userId: '01HUSER0000000000000000009',
        userName: 'haruka',
        nickname: 'はるか',
      },
    },
    applications: [
      application({
        id: '01HUSER0000000000000000006',
        name: 'tsubasa',
        nickname: 'つばさ',
        participantType: 'KEEPER',
        appliedAt: '2026-11-29T05:00:00Z',
        message: 'このシナリオは2回回したことがあります。',
      }),
    ],
  },
};

/** 申請がまだ無い。 */
export const Empty: Story = { name: '空', args: { applications: [] } };

/** 検索に一致する申請が無い。 */
export const NoSearchResults: Story = {
  name: '検索結果なし',
  parameters: { searchParams: '?q=存在しない名前' },
};

/** 承認に失敗し、カードにエラーが出る。 */
export const ApproveFailed: Story = {
  name: '承認失敗',
  beforeEach: () => {
    mocked(approveApplicationAction).mockResolvedValue(
      err({
        message: '承認できませんでした。時間をおいてもう一度お試しください',
      }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [approveButton] = await canvas.findAllByRole('button', {
      name: /の申請を承認する$/,
    });
    if (approveButton) await userEvent.click(approveButton);
    await expect(
      await canvas.findByText(
        '承認できませんでした。時間をおいてもう一度お試しください',
      ),
    ).toBeInTheDocument();
  },
};

/** 読み込み中。 */
export const Loading: Story = {
  name: '読み込み中',
  render: () => <ApplicationsLoading />,
};

export const Mobile: Story = { name: 'スマホ', ...Default, ...mobile };
export const MobileSeatsFull: Story = {
  name: '満席（スマホ）',
  ...SeatsFull,
  ...mobile,
};
export const MobileBulkReject: Story = {
  ...BulkReject,
  ...mobile,
  name: '一括拒否（スマホ）',
};
export const MobileEmpty: Story = { name: '空（スマホ）', ...Empty, ...mobile };
export const MobileApproveFailed: Story = {
  name: '承認失敗（スマホ）',
  ...ApproveFailed,
  ...mobile,
};
export const MobileLoading: Story = {
  name: '読み込み中（スマホ）',
  ...Loading,
  ...mobile,
};
