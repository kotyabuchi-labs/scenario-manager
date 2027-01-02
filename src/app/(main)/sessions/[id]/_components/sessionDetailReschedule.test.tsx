import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import { rescheduleSessionAction } from '../actions';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createDetail,
  gm,
  holdResponse,
  MANAGERS,
  NON_MANAGERS,
  openAsManager,
  openSessionDetail,
  statValue,
} from '@/__tests__/helpers/sessionDetail';
import { err, ok } from '@/types/result';

import type { SessionDetail } from '../../interface';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/${mockSession.gameSessionId}`,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../actions', () => import('@/__tests__/helpers/sessionDetailActions'));
vi.mock('../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('../../../scenarios/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../scenarios/adapter')>()),
  getAllSystems: vi.fn(),
}));
vi.mock('../channelTemplateViewModel', () => ({
  loadChannelTemplateView: vi.fn(),
}));
vi.mock('../schedule/availability/adapter', () => ({
  hasUserAvailabilitySubmission: vi.fn(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));

// ダイアログを何度も開いて入力するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

type User = ReturnType<typeof userEvent.setup>;

const ENTRY = '日程を再調整する';
const PLAYED = '3月7日（土）20:00〜23:00';
const LAPSED = '3月14日（土）20:00〜23:00';
/** 選んでいない日の名前には「取り消し」が付くので、日時の始まりで探す */
const named = (date: string) => (name: string) => name.startsWith(date);
const UPCOMING = '3月21日（土）20:00〜23:00';
const createBlock = (
  id: string,
  day: string,
  blockOrder: number,
): SessionDetail['scheduleTimeBlocks'][number] => ({
  gameScheduleTimeBlockId: id,
  sessionId: mockSession.gameSessionId,
  startAt: `${day}T11:00:00Z`,
  endAt: `${day}T14:00:00Z`,
  blockOrder,
  createdBy: mockSession.creator.userId,
  createdAt: '2026-03-01T00:00:00Z',
  updatedAt: '2026-03-01T00:00:00Z',
});
const playedBlock = createBlock('01JNPAYED00000000000000001', '2026-03-07', 1);
const lapsedBlock = createBlock('01JNAPSED00000000000000002', '2026-03-14', 2);
const upcomingBlock = createBlock(
  '01JNPCMNG00000000000000003',
  '2026-03-21',
  3,
);
const confirmed = {
  sessionPhase: 'PREPARATION',
  schedulePhase: 'CONFIRMED',
  scheduleDate: upcomingBlock.startAt,
  scheduleTimeBlocks: [upcomingBlock],
} satisfies Partial<SessionDetail>;
const started = {
  ...confirmed,
  sessionPhase: 'IN_PROGRESS',
  scheduleDate: playedBlock.startAt,
  scheduleTimeBlocks: [playedBlock, lapsedBlock],
} satisfies Partial<SessionDetail>;

/** 「セッションの操作」のメニューを開く。操作が1つも無い利用者にはボタンが無い */
const openMenu = async (user: User) => {
  const trigger = screen.queryByRole('button', { name: 'セッションの操作' });
  if (trigger === null) return false;
  await user.click(trigger);
  await screen.findByRole('menu');
  return true;
};
const openDialog = async (user: User) => {
  await openMenu(user);
  await user.click(screen.getByRole('menuitem', { name: ENTRY }));
  return within(await screen.findByRole('dialog', { name: '日程の再調整' }));
};
type Dialog = Awaited<ReturnType<typeof openDialog>>;
const message = (dialog: Dialog) =>
  dialog.getByRole('textbox', { name: '参加者へのメッセージ' });
const submit = async (user: User, dialog: Dialog) => {
  // エラーの表示後もtransitionが完了するまではボタンが処理中の名前を持つ。
  const ready = await dialog.findByRole('button', { name: '再調整を始める' });
  await user.click(ready);
};

beforeEach(() => {
  mockVisibleClientRects();
  // 3月14日の開始は過ぎていて、3月21日はまだ来ていない
  vi.useFakeTimers({ now: new Date('2026-03-17T00:00:00Z'), toFake: ['Date'] });
  return () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetAllMocks();
  };
});

describe('日程の再調整', () => {
  it(
    '日程が確定済みの募集中・準備中・進行中のセッションで、主催者だけに操作を出す',
    { meta: { criteria: ['sessions.schedule.reschedule.entry'] } },
    async () => {
      const user = userEvent.setup();
      const hasEntry = async (
        viewerId: string | null,
        overrides: Partial<SessionDetail>,
      ) => {
        await openSessionDetail({ viewerId, session: createDetail(overrides) });
        return (
          (await openMenu(user)) &&
          screen.queryByRole('menuitem', { name: ENTRY }) !== null
        );
      };

      for (const viewerId of MANAGERS) {
        for (const sessionPhase of [
          'RECRUITING',
          'PREPARATION',
          'IN_PROGRESS',
        ] as const) {
          expect(await hasEntry(viewerId, { ...confirmed, sessionPhase })).toBe(
            true,
          );
        }
        expect(
          await hasEntry(viewerId, {
            sessionPhase: 'PREPARATION',
            schedulePhase: 'ADJUSTING',
          }),
        ).toBe(false);
        expect(
          await hasEntry(viewerId, { ...confirmed, sessionPhase: 'COMPLETED' }),
        ).toBe(false);
      }
      for (const viewerId of NON_MANAGERS) {
        expect(await hasEntry(viewerId, confirmed)).toBe(false);
      }
    },
  );

  it(
    '取り消す日程とメッセージの欄を出し、キャンセルすると確定のまま残る',
    { meta: { criteria: ['sessions.schedule.reschedule.confirm'] } },
    async () => {
      const user = userEvent.setup();
      await openAsManager(confirmed);
      const dialog = await openDialog(user);

      expect(
        dialog.getByRole('heading', { name: '取り消す日程' }),
      ).toBeVisible();
      expect(
        dialog.getAllByRole('listitem').map(({ textContent }) => textContent),
      ).toEqual([UPCOMING]);
      expect(message(dialog)).toHaveValue('');
      expect(message(dialog)).not.toBeRequired();
      expect(
        dialog.getByRole('button', { name: '再調整を始める' }),
      ).toHaveAccessibleDescription(
        '提出済みのスケジュールを残したまま、参加者に見直しを依頼します。',
      );
      expect(
        dialog.queryByRole('group', { name: '実際に遊んだ日' }),
      ).toBeNull();

      await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(rescheduleSessionAction).not.toHaveBeenCalled();
      expect(statValue('開催日')).toContain('3月21日');
    },
  );

  it(
    '開始時刻を過ぎた日程から、遊んだ日を選んで残せる',
    { meta: { criteria: ['sessions.schedule.reschedule.played-dates'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(rescheduleSessionAction).mockResolvedValue(ok(undefined));
      await openAsManager({
        ...started,
        scheduleTimeBlocks: [playedBlock, lapsedBlock, upcomingBlock],
      });
      const dialog = await openDialog(user);

      const choices = within(
        dialog.getByRole('group', { name: '実際に遊んだ日' }),
      );
      const [played, lapsed, ...rest] = choices.getAllByRole('checkbox');
      expect(rest).toEqual([]);
      expect(played).toHaveAccessibleName(`${PLAYED}取り消し`);
      expect(lapsed).toHaveAccessibleName(`${LAPSED}取り消し`);
      expect(played).not.toBeChecked();
      expect(lapsed).not.toBeChecked();
      // まだ来ていない日程は残せないので、取り消す日程に並べる
      expect(
        dialog.getAllByRole('listitem').map(({ textContent }) => textContent),
      ).toEqual([UPCOMING]);

      await user.click(choices.getByRole('checkbox', { name: named(PLAYED) }));
      expect(played).toHaveAccessibleName(PLAYED);
      await user.click(choices.getByRole('checkbox', { name: named(LAPSED) }));
      await user.click(choices.getByRole('checkbox', { name: named(LAPSED) }));
      await submit(user, dialog);

      await waitFor(() =>
        expect(rescheduleSessionAction).toHaveBeenCalledExactlyOnceWith(
          mockSession.gameSessionId,
          {
            keptTimeBlockIds: [playedBlock.gameScheduleTimeBlockId],
            message: '',
          },
          false,
        ),
      );
    },
  );

  it(
    '始めるとダイアログが閉じ、日程の調整中の表示に変わって知らせが出る',
    { meta: { commonEvidence: ['session-reschedule-pending'] } },
    async () => {
      const user = userEvent.setup();
      const detail = await openAsManager(confirmed);
      const { respond } = holdResponse(rescheduleSessionAction);
      const dialog = await openDialog(user);
      await user.type(message(dialog), '体調不良のため');
      await submit(user, dialog);

      const pending = await dialog.findByRole('button', {
        name: /再調整を始めています...$/,
      });
      await user.click(pending);
      await user.keyboard('{Escape}');
      expect(screen.getByRole('dialog')).toBeVisible();
      expect(rescheduleSessionAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
        { keptTimeBlockIds: [], message: '体調不良のため' },
        false,
      );

      await detail.refresh({
        schedulePhase: 'ADJUSTING',
        scheduleDate: null,
        scheduleTimeBlocks: [],
      });
      await respond(ok(undefined));
      expect(await screen.findByText('日程の再調整を始めました')).toBeVisible();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(
        screen.getByRole('link', { name: '日程を確定する' }),
      ).toBeVisible();
    },
  );

  it(
    '失敗すると、入力と選んだ日程を残したままエラーを出し、日程は確定のまま',
    {
      meta: {
        criteria: ['sessions.schedule.error.reschedule-failed'],
        commonEvidence: [
          'session-reschedule-failure',
          'session-reschedule-unknown',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      vi.mocked(rescheduleSessionAction)
        .mockResolvedValueOnce(
          err({ message: '日程の再調整を始められませんでした' }),
        )
        .mockRejectedValue(new Error('応答が返らない'));
      await openSessionDetail({
        viewerId: gm.userId,
        session: createDetail(started),
      });
      const dialog = await openDialog(user);
      await user.click(dialog.getByRole('checkbox', { name: named(PLAYED) }));
      await user.type(message(dialog), '人数が揃わなかったため');

      for (const reason of [
        '日程の再調整を始められませんでした',
        'サーバーに接続できず、日程の再調整を始められたか確認できませんでした',
      ]) {
        await submit(user, dialog);
        await waitFor(() =>
          expect(dialog.getByRole('alert')).toHaveTextContent(reason),
        );
        expect(
          dialog.getByRole('checkbox', { name: named(PLAYED) }),
        ).toBeChecked();
        expect(
          dialog.getByRole('checkbox', { name: named(LAPSED) }),
        ).not.toBeChecked();
        expect(message(dialog)).toHaveValue('人数が揃わなかったため');
      }
      await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(statValue('開催日')).toContain('3月7日');
    },
  );
});
