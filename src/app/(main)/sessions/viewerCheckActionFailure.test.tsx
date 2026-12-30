import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from './[id]/__mocks__/detailMocks';
import { BasicInfoSection } from './[id]/_components/BasicInfoSection';
import { CancelApplicationDialog } from './[id]/_components/CancelApplicationDialog';
import { CancelSessionDialog } from './[id]/_components/CancelSessionDialog';
import { CompleteSessionDialog } from './[id]/_components/CompleteSessionDialog';
import { GMNotesSection } from './[id]/_components/GMNotesSection';
import { CharacterSheetEdit } from './[id]/_components/ParticipantsSection/CharacterSheetEdit';
import { RequestCharacterSheetsButton } from './[id]/_components/ParticipantsSection/RequestCharacterSheetsButton';
import { ParticipationRequestDialog } from './[id]/_components/ParticipationRequestDialog';
import { SessionActions } from './[id]/_components/SessionActions';
import { ToolsSection } from './[id]/_components/ToolsSection';
import { WithdrawDialog } from './[id]/_components/WithdrawDialog';
import { cancelApplicationAction } from './[id]/actions';
import { ApplicationApprovalContent } from './[id]/applications/_components/ApplicationApprovalContent';
import { ApplicationCard } from './[id]/applications/_components/ApplicationCard';
import applicationsMeta from './[id]/applications/ApplicationsPage.stories';
import { SubmitAvailabilityWorkspace } from './[id]/schedule/availability/_components/SubmitAvailabilityWorkspace';
import { saveAvailabilityTimeBlocksAction } from './[id]/schedule/availability/actions';
import { ScheduleConfirmContent } from './[id]/schedule/confirm/_components/ScheduleConfirmContent';
import { confirmScheduleTimeBlocksAction } from './[id]/schedule/confirm/actions';
import confirmMeta, {
  BelowMinimum,
} from './[id]/schedule/confirm/ScheduleConfirmPage.stories';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';

import type { ReactNode } from 'react';
import type { SessionLink } from './interface';

const REASON = '利用者を確認できませんでした。時間をおいて再度お試しください';

// 部品と本物の Action をつなぎ、利用者の確認だけを障害にする
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock(
  '@/lib/currentUser',
  () => import('@/__tests__/helpers/unavailableViewer'),
);
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/sessions/session-1',
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const sessionId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const userId = '01ARZ3NDEKTSV4RRFFQ69G5FAW';
const timestamp = '2026-12-01T03:00:00.000Z';
const link = {
  linkId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  sessionId,
  linkType: 'CCFOLIA',
  url: 'https://ccfolia.com/rooms/example',
  label: 'セッション会場',
  createdAt: timestamp,
  updatedAt: timestamp,
} satisfies SessionLink;
const dialogProps = { sessionId, open: true, onOpenChange: vi.fn() };

type Operation = {
  name: string;
  ui: ReactNode;
  operate: (user: UserEvent) => Promise<void>;
};

const press = (user: UserEvent, name: string | RegExp) =>
  user.click(screen.getByRole('button', { name }));

/** ダイアログが開いている間は背後のボタンが対象から外れるので、名前だけで選べる */
const pressInDialog = async (user: UserEvent, name: string) =>
  user.click(await screen.findByRole('button', { name }));

const QueryWrapper = createQueryTestWrapper({
  queryClient: createTestQueryClient(),
});

const expectReason = async ({ name, ui, operate }: Operation) => {
  render(
    <QueryWrapper>
      <JotaiProvider>
        <SystemMessage />
        {ui}
      </JotaiProvider>
    </QueryWrapper>,
  );
  await operate(userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));

  const reason = await screen.findByText(new RegExp(REASON));
  // 保存中の入力欄を隠して残す画面では、理由が入ってから入力欄が戻るまでに間がある
  await waitFor(() => expect(reason, name).toBeVisible());
  // 読み上げにも伝わるよう、その場の alert か、画面の上部のメッセージの領域の中に出す
  expect(
    reason.closest('[role="alert"], [aria-live="polite"]'),
    name,
  ).not.toBeNull();
  cleanup();
};

describe('利用者を確認できないときのセッションの操作', () => {
  beforeEach(() => {
    mockVisibleClientRects();
    // Story の候補日（2026年12月）に合わせる
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      now: new Date('2026-12-01T12:00:00+09:00'),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it(
    '詳細の保存・変更は、確認できなかった理由をエラーとして出す',
    { meta: { criteria: ['sessions.detail.error.viewer-reason'] } },
    async () => {
      const operations: Operation[] = [
        {
          name: '基本情報の保存',
          ui: <BasicInfoSection session={mockSession} showEditButton />,
          operate: async (user) => {
            await press(user, '基本情報を編集');
            await press(user, '保存');
          },
        },
        {
          name: 'GMメモの保存',
          ui: <GMNotesSection sessionId={sessionId} memo="" showEditButton />,
          operate: async (user) => {
            await press(user, 'GMメモを編集');
            await press(user, '保存');
          },
        },
        {
          name: 'リンクの追加',
          ui: (
            <ToolsSection
              sessionId={sessionId}
              userRole="manager"
              canViewLinks
              links={[]}
            />
          ),
          operate: async (user) => {
            await press(user, 'リンクを追加');
            const url = await screen.findByRole('textbox', { name: 'URL' });
            await user.type(url, link.url);
            await pressInDialog(user, '追加');
          },
        },
        {
          name: 'リンクの編集',
          ui: (
            <ToolsSection
              sessionId={sessionId}
              userRole="manager"
              canViewLinks
              links={[link]}
            />
          ),
          operate: async (user) => {
            await press(user, `${link.label}を編集`);
            await pressInDialog(user, '更新');
          },
        },
        {
          name: 'リンクの削除',
          ui: (
            <ToolsSection
              sessionId={sessionId}
              userRole="manager"
              canViewLinks
              links={[link]}
            />
          ),
          operate: async (user) => {
            await press(user, `${link.label}を削除`);
            await pressInDialog(user, '削除する');
          },
        },
        {
          name: 'キャラシの保存',
          ui: (
            <CharacterSheetEdit
              sessionId={sessionId}
              characterSheetUrl={link.url}
              participantType="PLAYER"
            />
          ),
          operate: async (user) => {
            await press(user, 'キャラクターシートURLを編集');
            await press(user, '保存');
          },
        },
        {
          name: 'キャラシの依頼',
          ui: (
            <RequestCharacterSheetsButton
              sessionId={sessionId}
              pendingCount={1}
            />
          ),
          operate: (user) => press(user, 'キャラシの登録を促す'),
        },
        {
          name: '募集の締め切り',
          ui: (
            <SessionActions
              session={mockSession}
              userRole="manager"
              onEditCapacity={() => {}}
              currentUserId={mockSession.creator.userId}
            />
          ),
          operate: async (user) => {
            await press(user, '募集を締め切る');
            await pressInDialog(user, '締め切る');
          },
        },
        {
          name: 'セッションの取り消し',
          ui: <CancelSessionDialog {...dialogProps} sessionName="月の裏側" />,
          operate: async (user) => {
            await user.type(
              await screen.findByRole('textbox', { name: /取り消す/ }),
              '取り消す',
            );
            await pressInDialog(user, 'セッションを取り消す');
          },
        },
        {
          name: '完了',
          ui: (
            <CompleteSessionDialog
              {...dialogProps}
              expectedUpdatedAt={timestamp}
              scenarioName="月の裏側"
              canReview
              scheduleLabel="12月13日"
            />
          ),
          operate: (user) => pressInDialog(user, '完了する'),
        },
      ];
      for (const operation of operations) await expectReason(operation);
    },
  );

  it(
    '参加の申請・取り消し・辞退・承認・拒否・一括拒否は、確認できなかった理由をエラーとして出す',
    { meta: { criteria: ['sessions.participation.error.viewer-reason'] } },
    async () => {
      const application = {
        sessionId,
        userId,
        participantType: 'PLAYER',
        participantStatus: 'PENDING',
        appliedAt: timestamp,
        applicationMessage: null,
        approvedAt: null,
        user: {
          userId,
          userName: 'alice',
          nickname: 'アリス',
          image: null,
          bio: null,
        },
      } as const;
      const card = (
        <ApplicationCard
          application={application}
          sessionId={sessionId}
          canReview
          keeper={null}
        />
      );
      const operations: Operation[] = [
        {
          name: '申請',
          ui: (
            <ParticipationRequestDialog
              {...dialogProps}
              participantCount={1}
              scheduleLabel="12月13日"
              hasKeeper
            />
          ),
          operate: (user) => pressInDialog(user, '申請を送る'),
        },
        {
          name: '申請の取り消し',
          ui: (
            <CancelApplicationDialog
              {...dialogProps}
              onCancel={cancelApplicationAction}
            />
          ),
          operate: (user) => pressInDialog(user, '申請を取り消す'),
        },
        {
          name: '辞退',
          ui: <WithdrawDialog {...dialogProps} />,
          operate: async (user) => {
            await user.type(await screen.findByRole('textbox'), '体調不良');
            await pressInDialog(user, '辞退する');
          },
        },
        {
          name: '承認',
          ui: card,
          operate: (user) => press(user, 'アリスの申請を承認する'),
        },
        {
          name: '拒否',
          ui: card,
          operate: async (user) => {
            await press(user, 'アリスの申請を拒否する');
            await pressInDialog(user, '拒否する');
          },
        },
        {
          name: '一括拒否',
          ui: (
            <NuqsTestingAdapter>
              <ApplicationApprovalContent
                {...applicationsMeta.args}
                sessionId={sessionId}
                applications={[application]}
                summary={{
                  ...applicationsMeta.args.summary,
                  sessionPhase: 'PREPARATION',
                }}
              />
            </NuqsTestingAdapter>
          ),
          operate: async (user) => {
            await press(user, '承認待ちをすべて拒否する');
            await pressInDialog(user, 'すべて拒否する');
          },
        },
      ];
      for (const operation of operations) await expectReason(operation);
    },
  );

  it(
    'スケジュールの保存と日程の確定は、確認できなかった理由を出す',
    { meta: { criteria: ['sessions.schedule.error.viewer-reason'] } },
    async () => {
      const { workspaceData } = confirmMeta.args;
      await expectReason({
        name: 'スケジュールの保存',
        ui: (
          <SubmitAvailabilityWorkspace
            workspaceData={workspaceData}
            cancelHref="/sessions"
            onSaveTimeBlocks={(timeBlocks, lastSavedAt) =>
              saveAvailabilityTimeBlocksAction(sessionId, {
                timeBlocks,
                lastSavedAt,
              })
            }
          />
        ),
        operate: async (user) => {
          const [remove] = screen.getAllByRole('button', { name: /削除/ });
          if (!remove) throw new Error('提出済みの時間帯がありません');
          await user.click(remove);
          await press(user, '提出を保存');
        },
      });
      await expectReason({
        name: '日程の確定',
        ui: (
          <ScheduleConfirmContent
            {...confirmMeta.args}
            {...BelowMinimum.args}
            onConfirmTimeBlocks={(timeBlocks, lastSavedAt) =>
              confirmScheduleTimeBlocksAction(sessionId, {
                timeBlocks,
                lastSavedAt,
              })
            }
          />
        ),
        operate: (user) => press(user, '日程を確定'),
      });
    },
  );
});
