import { Fragment } from 'react';
import {
  cleanup,
  configure,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, vi } from 'vitest';

import { renderRoute } from './renderRoute';
import { createScheduleDb } from './scheduleDb';

import SubmitPage from '@/app/(main)/sessions/[id]/schedule/availability/page';
import ConfirmPage from '@/app/(main)/sessions/[id]/schedule/confirm/page';
import SessionsErrorPage from '@/app/(main)/sessions/error';
import { canLeave } from '@/lib/leaveGuard';
import { getPageViewerId } from '@/lib/pageViewerId';
import { createDbClient } from '@/lib/supabase/server';

import type { ComponentType, PropsWithChildren } from 'react';
import type { Tables } from '@/db/types';
import type { FailingRead } from './scheduleDb';

// 画面全体を描くので、負荷の高い CI では、保存のあとの表示が既定の1秒に間に合わないことがある
configure({ asyncUtilTimeout: 3000 });

// 詳細へ戻る先を組み立てるため、モックの ID ではなく正しい形の ID を使う
export const sessionId = '01JSXSXN000000000000000001';

/** 主催者。session_participants には行が無い */
export const HOST = 'id-あき';
/** 主催者でない GM */
export const GM = 'id-げん';
export const PLAYER = 'id-みな';
export const SPECTATOR = 'id-かい';
export const WITHDRAWN = 'id-はる';
export const PENDING = 'id-そら';

/** 保存済みの行の作成・更新の日時。日本時間では11月26日になったばかりの時刻 */
export const SUBMITTED_AT = '2026-11-25T15:30:00+00:00';

const participants = [
  [GM, 'KEEPER', 'CONFIRMED'],
  [PLAYER, 'PLAYER', 'CONFIRMED'],
  [SPECTATOR, 'SPECTATOR', 'CONFIRMED'],
  [WITHDRAWN, 'PLAYER', 'WITHDRAWN'],
  [PENDING, 'PLAYER', 'PENDING'],
] as const satisfies [
  string,
  Tables<'session_participants'>['participant_type'],
  Tables<'session_participants'>['participant_status'],
][];

const everyone = [GM, PLAYER, SPECTATOR];

/** 日本時間の壁時計（例: `12-07T19:00`）で書いた開始と終了 */
type Slot = readonly [start: string, end: string];
export const toUtc = (wallClock: string) =>
  new Date(`2026-${wallClock}+09:00`).toISOString();

/** 提出されたスケジュール。だれが・いつからいつまで参加できるか */
type Submission = readonly [userId: string, ...slot: Slot];

/** 主催者と確定した参加者の全員が、同じ時間帯を提出した状態 */
export const submittedByAll = (...slots: readonly Slot[]): Submission[] =>
  slots.flatMap((slot) =>
    [HOST, ...everyone].map((userId): Submission => [userId, ...slot]),
  );

type OpenOptions = {
  viewerId?: string | null;
  /** 確定した参加者のうち、いることにする人 */
  members?: readonly string[];
  submissions?: readonly Submission[];
  confirmed?: readonly Slot[];
  minPlaytime?: number | null;
  phase?: Tables<'game_sessions'>['session_phase'];
  schedulePhase?: Tables<'game_sessions'>['schedule_phase'];
  /** 確定した日程を取り消して、調整し直しているか */
  isRescheduling?: boolean;
  failing?: readonly FailingRead[];
  /** ログインの案内など、アプリの外枠が置く部品で画面を包む */
  Wrapper?: ComponentType<PropsWithChildren>;
};

const createDb = ({
  members = everyone,
  submissions = [],
  confirmed = [],
  minPlaytime = 180,
  phase = 'PREPARATION',
  schedulePhase = 'ADJUSTING',
  isRescheduling = false,
  failing = [],
}: OpenOptions) => {
  const timestamps = { created_at: SUBMITTED_AT, updated_at: SUBMITTED_AT };
  return createScheduleDb(
    {
      game_sessions: [
        {
          game_session_id: sessionId,
          session_name: '深海卓 第2回',
          created_by_id: HOST,
          keeper_id: GM,
          manager_ids: [GM, HOST],
          session_phase: phase,
          schedule_phase: schedulePhase,
          rescheduled_at: isRescheduling ? SUBMITTED_AT : null,
          scenario: { min_playtime: minPlaytime },
        },
      ],
      session_participants: participants
        .filter(
          ([userId, , status]) =>
            status !== 'CONFIRMED' || members.includes(userId),
        )
        .map(([user_id, participant_type, participant_status]) => ({
          session_id: sessionId,
          user_id,
          participant_type,
          participant_status,
        })),
      session_availability_time_blocks: submissions.map(
        ([user_id, start, end], index) => ({
          availability_time_block_id: `submission-${index}`,
          session_id: sessionId,
          user_id,
          start_at: toUtc(start),
          end_at: toUtc(end),
          ...timestamps,
        }),
      ),
      game_schedule_time_blocks: confirmed.map(([start, end], index) => ({
        game_schedule_time_block_id: `confirmed-${index}`,
        session_id: sessionId,
        start_at: toUtc(start),
        end_at: toUtc(end),
        block_order: index + 1,
        created_by: HOST,
        ...timestamps,
      })),
      users: [HOST, ...participants.map(([userId]) => userId)].map(
        (user_id) => ({ user_id, user_name: user_id.slice(3), image: null }),
      ),
    },
    failing,
  );
};

const pages = { submit: SubmitPage, confirm: ConfirmPage };

/** 提出画面か確定画面を、DB の行だけを差し替えて開く。もう一度呼ぶと開き直す。 */
export const openSchedulePage = async (
  page: keyof typeof pages,
  options: OpenOptions = {},
) => {
  cleanup();
  const load = async (loadOptions: OpenOptions) => {
    const { viewerId = HOST, Wrapper = Fragment } = loadOptions;
    vi.mocked(getPageViewerId).mockResolvedValue(viewerId);
    vi.mocked(createDbClient).mockResolvedValue(
      createDb(loadOptions) as unknown as Awaited<
        ReturnType<typeof createDbClient>
      >,
    );
    return (
      <Wrapper>
        {await pages[page]({ params: Promise.resolve({ id: sessionId }) })}
      </Wrapper>
    );
  };
  const view = await renderRoute(() => load(options), SessionsErrorPage);
  return {
    ...view,
    /** 開いたまま、サーバーから読み直した内容に替える。 */
    refresh: async (nextOptions: OpenOptions) =>
      view.rerender(await load(nextOptions)),
  };
};

export const actionBar = () =>
  within(screen.getByRole('region', { name: '選択内容と操作' }));

/** delta は、履歴を動く件数（戻るは負の数）。 */
type NavigateInit = { navigationType: 'push' | 'traverse'; delta: number };
const CURRENT_INDEX = 3;

/** 戻る・進むを知らせる Navigation API の代わり（jsdom には無い）。画面を開く前に呼び、終わったら window から消す。 */
export const stubNavigation = () => {
  const navigation = Object.assign(new EventTarget(), {
    currentEntry: { index: CURRENT_INDEX },
  });
  const go = vi.spyOn(window.history, 'go').mockReturnValue();
  Object.defineProperty(window, 'navigation', {
    configurable: true,
    value: navigation,
  });
  /** 移動を知らせる。止められなければ true を返す */
  const navigate = ({ navigationType, delta }: NavigateInit) =>
    navigation.dispatchEvent(
      Object.assign(new Event('navigate', { cancelable: true }), {
        navigationType,
        destination: { index: CURRENT_INDEX + delta },
      }),
    );
  return { go, navigate };
};

/** タブを閉じる・再読み込みを知らせる。ブラウザーの確認が出るなら false を返す。 */
export const closeTab = () =>
  window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

const leaveDialog = () =>
  screen.findByRole('alertdialog', { name: '保存していない変更があります' });

/**
 * リンク・戻る・タブを閉じる操作で離れようとすると確認が出て、取りやめると画面に残ることを確かめる。
 * leftBy には、実際に離れたことを表す呼び出しを渡す。
 */
export const expectToStayWhenCanceled = async (
  { navigate }: ReturnType<typeof stubNavigation>,
  leftBy: readonly unknown[],
) => {
  const user = userEvent.setup();
  const leaveByMenu = vi.fn();
  for (const leave of [
    () => user.click(actionBar().getByRole('link', { name: 'キャンセル' })),
    () =>
      user.click(screen.getAllByRole('link', { name: /詳細/ })[0] as Element),
    async () => {
      expect(navigate({ navigationType: 'traverse', delta: -2 })).toBe(false);
    },
    // メニューの項目やログアウトのように、リンクを使わない移動
    async () => {
      expect(canLeave(leaveByMenu)).toBe(false);
    },
  ]) {
    await leave();
    const dialog = within(await leaveDialog());
    expect(
      dialog.getByText('このまま移動すると、変更は失われます。'),
    ).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  }
  expect(closeTab()).toBe(false);
  for (const left of [...leftBy, leaveByMenu])
    expect(left).not.toHaveBeenCalled();
};

/** 確認で「変更を捨てて移動」を選ぶ。 */
export const discardAndLeave = async () => {
  await userEvent.click(
    within(await leaveDialog()).getByRole('button', {
      name: '変更を捨てて移動',
    }),
  );
};
