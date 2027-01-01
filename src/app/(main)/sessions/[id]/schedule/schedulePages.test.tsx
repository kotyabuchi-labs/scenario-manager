import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveAvailabilityTimeBlocksAction } from './availability/actions';
import { confirmScheduleTimeBlocksAction } from './confirm/actions';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  actionBar,
  GM,
  HOST,
  openSchedulePage,
  PENDING,
  PLAYER,
  SPECTATOR,
  SUBMITTED_AT,
  sessionId,
  submittedByAll,
  toUtc,
  WITHDRAWN,
} from '@/__tests__/helpers/schedulePages';
import { err, ok } from '@/types/result';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), refresh }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('./availability/actions', () => ({
  saveAvailabilityTimeBlocksAction: vi.fn(),
}));
vi.mock('./confirm/actions', () => ({
  confirmScheduleTimeBlocksAction: vi.fn(),
}));

vi.setConfig({ testTimeout: 15_000 });

const toDetail = {
  digest: expect.stringMatching(
    new RegExp(`^NEXT_REDIRECT;[a-z]+;/sessions/${sessionId};`),
  ),
};
const outsiders = [WITHDRAWN, PENDING, 'id-無関係の人'];
const submitForm = () => screen.queryByRole('button', { name: '提出を保存' });
const confirmForm = () => screen.queryByRole('button', { name: '日程を確定' });
const saveAction = vi.mocked(saveAvailabilityTimeBlocksAction);
const confirmAction = vi.mocked(confirmScheduleTimeBlocksAction);
const removeButtons = () =>
  screen.queryAllByRole('button', { name: /を削除$/ });
const labels = (elements: HTMLElement[]) =>
  elements.map((element) => element.getAttribute('aria-label'));
const fill = (start: string, end: string) => {
  for (const [label, value] of [
    ['開始', start],
    ['終了', end],
  ] as const) {
    fireEvent.change(screen.getByLabelText(label, { exact: true }), {
      target: { value },
    });
  }
};
const PAGES = ['submit', 'confirm'] as const;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T12:00+09:00'));
  return () => {
    vi.useRealTimers();
    vi.resetAllMocks();
  };
});

describe('提出画面と確定画面を開ける人', () => {
  it(
    '未ログインで提出画面を開くと、提出の欄の代わりにログインの案内を出す',
    { meta: { criteria: ['sessions.schedule.access.submit-page-guest'] } },
    async () => {
      await openSchedulePage('submit', { viewerId: null });

      expect(
        screen.getByText('スケジュールを提出するにはログインが必要です'),
      ).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'ログイン / 新規登録' }),
      ).toBeEnabled();
      expect(submitForm()).toBeNull();
    },
  );

  it(
    '未ログインで確定画面を開くと、確定の欄の代わりにログインの案内を出す',
    { meta: { criteria: ['sessions.schedule.access.confirm-page-guest'] } },
    async () => {
      await openSchedulePage('confirm', { viewerId: null });

      expect(
        screen.getByText('日程を確定するにはログインが必要です'),
      ).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'ログイン / 新規登録' }),
      ).toBeEnabled();
      expect(confirmForm()).toBeNull();
    },
  );

  it(
    '確定した参加者でも主催者でもない人は、提出画面を開くとセッションの詳細へ移る',
    { meta: { criteria: ['sessions.schedule.access.submit-page-redirect'] } },
    async () => {
      for (const viewerId of outsiders) {
        await expect(
          openSchedulePage('submit', { viewerId }),
        ).rejects.toMatchObject(toDetail);
      }
      for (const viewerId of [HOST, GM, PLAYER, SPECTATOR]) {
        await openSchedulePage('submit', { viewerId });
        expect(submitForm()).toBeVisible();
      }
    },
  );

  it(
    '主催者でない人は、確定画面を開くとセッションの詳細へ移る',
    { meta: { criteria: ['sessions.schedule.access.confirm-page-redirect'] } },
    async () => {
      for (const viewerId of [PLAYER, SPECTATOR, ...outsiders]) {
        await expect(
          openSchedulePage('confirm', { viewerId }),
        ).rejects.toMatchObject(toDetail);
      }
      for (const viewerId of [HOST, GM]) {
        await openSchedulePage('confirm', { viewerId });
        expect(confirmForm()).toBeVisible();
      }
    },
  );

  it(
    '日程が確定済みか、募集中・準備中でなければ、提出画面を開くとセッションの詳細へ移る',
    {
      meta: {
        criteria: ['sessions.schedule.access.submit-page-phase-redirect'],
      },
    },
    async () => {
      for (const phase of ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const) {
        await expect(
          openSchedulePage('submit', { phase }),
        ).rejects.toMatchObject(toDetail);
      }
      for (const phase of ['RECRUITING', 'PREPARATION'] as const) {
        await expect(
          openSchedulePage('submit', { phase, schedulePhase: 'CONFIRMED' }),
        ).rejects.toMatchObject(toDetail);
        await openSchedulePage('submit', { phase });
        expect(submitForm()).toBeVisible();
      }
    },
  );

  it(
    '準備中でなければ、確定画面を開くとセッションの詳細へ移る',
    {
      meta: {
        criteria: ['sessions.schedule.access.confirm-page-phase-redirect'],
      },
    },
    async () => {
      for (const phase of [
        'RECRUITING',
        'IN_PROGRESS',
        'COMPLETED',
        'CANCELLED',
      ] as const) {
        await expect(
          openSchedulePage('confirm', { phase }),
        ).rejects.toMatchObject(toDetail);
      }
      // 準備中の間は、日程が確定済みでも確定し直せる
      for (const schedulePhase of ['ADJUSTING', 'CONFIRMED'] as const) {
        await openSchedulePage('confirm', { schedulePhase });
        expect(confirmForm()).toBeVisible();
      }
    },
  );
});

describe('提出画面と確定画面の取得の失敗', () => {
  const expectToRetryPermissionCheck = async (
    page: 'submit' | 'confirm',
    viewerId: string,
    table: 'session_participants' | 'game_sessions',
  ) => {
    const user = userEvent.setup();
    const view = await openSchedulePage(page, { viewerId, failing: [table] });
    refresh.mockImplementation(() => view.refresh({ viewerId }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      /^権限を確認できませんでした再試行$/,
    );
    expect(submitForm() ?? confirmForm()).toBeNull();

    await user.click(screen.getByRole('button', { name: '再試行' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(page === 'submit' ? submitForm() : confirmForm()).toBeVisible();
  };

  it(
    '提出画面で操作の権限を確認できなければ、詳細へ移さず、確認できなかったことを出し、再試行で読み直す',
    {
      meta: {
        criteria: ['sessions.schedule.error.permission-check'],
        commonEvidence: ['schedule-submit-permission-check-retry'],
      },
    },
    async () => {
      for (const [viewerId, table] of [
        [PLAYER, 'session_participants'],
        [GM, 'game_sessions'],
      ] as const) {
        await expectToRetryPermissionCheck('submit', viewerId, table);
      }
    },
  );

  it(
    '確定画面で操作の権限を確認できなければ、詳細へ移さず、確認できなかったことを出し、再試行で読み直す',
    {
      meta: {
        criteria: ['sessions.schedule.error.permission-check'],
        commonEvidence: ['schedule-confirm-permission-check-retry'],
      },
    },
    () => expectToRetryPermissionCheck('confirm', GM, 'game_sessions'),
  );

  it(
    '表示に必要な情報を取得できなければ、見つからない画面の代わりに取得できなかったことと再試行を出す',
    { meta: { criteria: ['sessions.schedule.error.workspace-load'] } },
    async () => {
      for (const page of PAGES) {
        for (const table of [
          'session_availability_time_blocks',
          'game_schedule_time_blocks',
          'users',
          // 権限は確かめられて、セッションの状態だけを読めない
          'game_sessions.session_phase',
        ] as const) {
          await openSchedulePage(page, { failing: [table] });

          expect(screen.getByRole('alert')).toHaveTextContent(
            'セッションを取得できませんでした',
          );
          expect(screen.getByRole('button', { name: '再試行' })).toBeEnabled();
          expect(submitForm() ?? confirmForm()).toBeNull();
        }
      }
    },
  );
});

describe('提出画面と確定画面に共通の表示と操作', () => {
  it(
    '端末のタイムゾーンによらず、日付・時刻と日の区切りは日本時間で出す',
    { meta: { criteria: ['sessions.schedule.display.jst'] } },
    async () => {
      const user = userEvent.setup();
      saveAction.mockResolvedValue(ok([]));
      const submissions = [
        // UTC では前の日に始まる
        [PLAYER, '12-12T08:00', '12-12T10:00'],
        [GM, '12-12T23:30', '12-13T00:30'],
      ] as const;
      const offsets = new Set<number>();
      for (const timeZone of [
        'Asia/Tokyo',
        'UTC',
        'America/Los_Angeles',
        'Pacific/Kiritimati',
      ]) {
        vi.stubEnv('TZ', timeZone);
        offsets.add(new Date().getTimezoneOffset());
        // 日本時間では12月10日になったばかりの時刻
        vi.setSystemTime(new Date('2026-12-10T00:30+09:00'));

        await openSchedulePage('submit', { viewerId: PLAYER, submissions });
        expect(actionBar().getByRole('status')).toHaveTextContent(
          '11月26日に提出済み',
        );
        expect(
          screen.getByRole('heading', { name: '12月12日（土）に追加' }),
        ).toBeVisible();
        expect(labels(removeButtons())).toEqual([
          '12/12 (土) 08:00から10:00を削除',
        ]);
        expect(
          screen.getByRole('button', {
            name: '12月12日 あなたのスケジュール1件 8:00〜10:00 他1人が参加可能',
          }),
        ).toBeEnabled();
        expect(screen.getByRole('button', { name: /12月9日/ })).toBeDisabled();
        expect(screen.getByRole('button', { name: /12月10日/ })).toBeEnabled();
        expect(
          screen.getByRole('button', { name: '23:30〜翌00:30' }),
        ).toBeVisible();

        fill('2026-12-13T00:00', '2026-12-13T02:00');
        await user.click(
          screen.getByRole('button', { name: 'スケジュールを追加' }),
        );
        await waitFor(() =>
          expect(labels(removeButtons())).toContain(
            '12/13 (日) 00:00から02:00を削除',
          ),
        );
        await user.click(
          actionBar().getByRole('button', { name: '提出を保存' }),
        );
        expect(saveAction).toHaveBeenLastCalledWith(
          sessionId,
          {
            timeBlocks: [
              { startAt: toUtc('12-12T08:00'), endAt: toUtc('12-12T10:00') },
              { startAt: toUtc('12-13T00:00'), endAt: toUtc('12-13T02:00') },
            ],
            lastSavedAt: SUBMITTED_AT,
          },
          false,
        );

        await openSchedulePage('confirm', {
          submissions: [
            ...submissions,
            ...submittedByAll(['12-14T08:00', '12-14T10:00']),
          ],
          confirmed: [['12-12T08:00', '12-12T10:00']],
        });
        expect(labels(removeButtons())).toEqual([
          '12/12 (土) 08:00から10:00を削除',
        ]);
        expect(
          screen.getByRole('button', {
            name: '12月12日 半数以上 必須参加者2/3人が参加可能 選択中の日程 8:00〜10:00',
          }),
        ).toBeEnabled();
        expect(
          labels(
            within(
              screen.getByRole('region', {
                name: '12月12日（土）の参加できる時間',
              }),
            ).getAllByRole('img'),
          ),
        ).toEqual(['げん 23:30から翌0:30', 'みな 8:00から10:00']);
        expect(
          screen.getByRole('button', { name: /12\/14 \(月\) 08:00〜10:00/ }),
        ).toBeVisible();
        vi.unstubAllEnvs();
      }
      // タイムゾーンの差し替えが、日付の計算まで届いている
      expect(offsets.size).toBe(4);
    },
  );

  it(
    '参加できる人数の段階と全員がそろう帯は、色のほかに文字でも区別できる',
    { meta: { criteria: ['sessions.schedule.a11y.not-color-only'] } },
    async () => {
      await openSchedulePage('confirm', {
        submissions: [
          ...submittedByAll(['12-12T19:00', '12-12T22:00']),
          [PLAYER, '12-13T19:00', '12-13T22:00'],
          [GM, '12-14T19:00', '12-14T22:00'],
          [PLAYER, '12-14T19:00', '12-14T22:00'],
        ],
      });

      const levels = ['1人以上', '半数以上', '全員'];
      expect(
        within(screen.getByRole('list', { name: '参加できる必須参加者の凡例' }))
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual(levels);
      expect(
        [/12月13日/, /12月14日/, /12月12日/].map(
          (name) =>
            screen
              .getByRole('button', { name })
              .getAttribute('aria-label')
              ?.split(' ')[1],
        ),
      ).toEqual(levels);
      expect(
        screen.getByRole('img', { name: '全員（必須） 19:00から22:00' }),
      ).toBeVisible();
    },
  );

  it(
    '保存・確定の成功と失敗、入力のエラーは、読み上げの対象の領域に出る',
    { meta: { criteria: ['sessions.schedule.a11y.status-announced'] } },
    async () => {
      const user = userEvent.setup();
      const announced = (role: 'alert' | 'status', text: string) =>
        waitFor(() =>
          expect(
            screen.getAllByRole(role).map(({ textContent }) => textContent),
          ).toContain(text),
        );
      const overlapping = ['2026-12-12T20:00', '2026-12-12T21:00'] as const;
      const slot = ['12-12T19:00', '12-12T22:00'] as const;

      saveAction
        .mockResolvedValueOnce(err({ message: '理由' }))
        .mockResolvedValueOnce(ok([]));
      await openSchedulePage('submit', {
        viewerId: PLAYER,
        submissions: [
          [PLAYER, ...slot],
          [GM, '12-12T21:00', '12-12T23:00'],
        ],
      });
      // 読み上げは、文言が入る前から領域が画面にあるときに確実に働く
      const submitStatus = actionBar().getByRole('status');
      fill(...overlapping);
      await user.click(
        screen.getByRole('button', { name: 'スケジュールを追加' }),
      );
      await announced('alert', '既存のスケジュールと時間が重複しています');
      await user.click(screen.getByRole('button', { name: '21:00〜23:00' }));
      expect(
        within(
          screen.getByRole('complementary', { name: '他の人のスケジュール' }),
        ).getByRole('alert'),
      ).toHaveTextContent('既存のスケジュールと時間が重複しています');
      await user.click(screen.getByRole('button', { name: /を削除$/ }));
      const save = () =>
        actionBar().findByRole('button', { name: '提出を保存' });
      await user.click(await save());
      await announced('alert', 'スケジュールを保存できませんでした。理由');
      await user.click(await save());
      await announced('status', 'スケジュールを保存しました。');
      expect(submitStatus).toHaveTextContent('スケジュールを保存しました。');

      confirmAction
        .mockResolvedValueOnce(err({ message: '理由' }))
        .mockResolvedValueOnce(ok([]));
      await openSchedulePage('confirm', {
        submissions: submittedByAll(['12-12T21:00', '12-12T23:00']),
        confirmed: [slot],
      });
      const confirmStatus = actionBar().getByRole('status');
      fill(...overlapping);
      await user.click(screen.getByRole('button', { name: '追加' }));
      await announced('alert', '選択中の日程と時間が重複しています');
      await user.click(
        screen.getByRole('button', { name: /12\/12 \(土\) 21:00〜23:00/ }),
      );
      await announced(
        'alert',
        '選択中の日程と時間が重複するため、この候補は追加できません',
      );
      const confirm = () =>
        actionBar().findByRole('button', { name: '日程を確定' });
      await user.click(await confirm());
      await announced('alert', '日程を確定できませんでした。理由');
      await user.click(await confirm());
      await announced('status', '確定日程を保存しました。');
      expect(confirmStatus).toHaveTextContent('確定日程を保存しました。');
    },
  );

  it(
    '日の選択から保存・確定まで、ドロワーの開閉も含めてキーボードだけで操作できる',
    { meta: { criteria: ['sessions.schedule.a11y.keyboard'] } },
    async () => {
      const user = userEvent.setup();
      mockVisibleClientRects();
      saveAction.mockResolvedValue(ok([]));
      confirmAction.mockResolvedValue(ok([]));
      const press = async (
        name: string | RegExp,
        scope: Pick<typeof screen, 'getAllByRole'> = screen,
      ) => {
        const target = await waitFor(() => {
          const [button] = scope.getAllByRole('button', { name });
          expect(button).toBeEnabled();
          return button;
        });
        for (let count = 0; document.activeElement !== target; count += 1) {
          if (count > 100) throw new Error(`Tab で届きません: ${name}`);
          await user.tab();
        }
        await user.keyboard('{Enter}');
      };
      /** 選んでいる日から、矢印キーで次の日を選ぶ */
      const pressNextDay = async (current: RegExp) => {
        const day = screen.getByRole('button', { name: current });
        for (let count = 0; document.activeElement !== day; count += 1) {
          if (count > 100) throw new Error(`Tab で届きません: ${current}`);
          await user.tab();
        }
        await user.keyboard('{ArrowRight}{Enter}');
      };
      const useDrawer = async (opener: RegExp, inside: string | RegExp) => {
        await press(opener);
        const drawer = await screen.findByRole('dialog');
        await waitFor(() =>
          expect(drawer).toContainElement(
            document.activeElement as HTMLElement,
          ),
        );
        await press(inside, within(drawer));
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await waitFor(() =>
          expect(screen.getByRole('button', { name: opener })).toHaveFocus(),
        );
      };

      await openSchedulePage('submit', {
        viewerId: PLAYER,
        submissions: [
          [GM, '12-02T13:00', '12-02T15:00'],
          [GM, '12-02T19:00', '12-02T22:00'],
        ],
      });
      await pressNextDay(/12月1日/);
      expect(
        await screen.findByRole('heading', { name: '12月2日（水）に追加' }),
      ).toBeVisible();
      await press('スケジュールを追加');
      await waitFor(() => expect(removeButtons()).toHaveLength(1));
      await press(/を削除$/);
      expect(removeButtons()).toHaveLength(0);
      await press('19:00〜22:00');
      expect(removeButtons()).toHaveLength(1);
      await useDrawer(/^他の人のスケジュール$/, '13:00〜15:00');
      expect(removeButtons()).toHaveLength(2);
      await press('提出を保存');
      expect(
        await screen.findByText('スケジュールを保存しました。'),
      ).toBeVisible();

      await openSchedulePage('confirm', {
        submissions: submittedByAll(
          ['12-02T13:00', '12-02T15:00'],
          ['12-02T19:00', '12-02T22:00'],
        ),
      });
      await pressNextDay(/12月2日/);
      await press('追加');
      await waitFor(() => expect(removeButtons()).toHaveLength(1));
      await press(/を削除$/);
      expect(removeButtons()).toHaveLength(0);
      await press(/共通 3時間/);
      expect(removeButtons()).toHaveLength(1);
      await useDrawer(/^おすすめ \(/, /共通 2時間/);
      expect(removeButtons()).toHaveLength(2);
      await press('日程を確定');
      expect(await screen.findByText('確定日程を保存しました。')).toBeVisible();
    },
  );
});
