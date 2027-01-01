import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { confirmScheduleTimeBlocksAction } from './confirm/actions';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import {
  actionBar,
  closeTab,
  discardAndLeave,
  expectToStayWhenCanceled,
  GM,
  HOST,
  openSchedulePage,
  PENDING,
  PLAYER,
  SPECTATOR,
  sessionId,
  stubNavigation,
  submittedByAll,
  toUtc,
  WITHDRAWN,
} from '@/__tests__/helpers/schedulePages';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { canLeave } from '@/lib/leaveGuard';
import { err, ok } from '@/types/result';

import type { PropsWithChildren } from 'react';

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('@/context', () => ({
  useAuth: () => ({
    user: { userId: 'id-あき' },
    isAuthenticated: true,
    isNewUser: false,
  }),
}));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => router,
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('./confirm/actions', () => ({
  confirmScheduleTimeBlocksAction: vi.fn(),
}));

vi.setConfig({ testTimeout: 15_000 });

const confirmAction = vi.mocked(confirmScheduleTimeBlocksAction);

const CONFIRMED_ROW = {
  gameScheduleTimeBlockId: 'confirmed',
  sessionId,
  startAt: toUtc('12-12T19:00'),
  endAt: toUtc('12-12T20:00'),
  blockOrder: 1,
  createdBy: HOST,
  createdAt: toUtc('12-10T12:00'),
  updatedAt: toUtc('12-10T12:00'),
};

const open = (options?: Parameters<typeof openSchedulePage>[1]) =>
  openSchedulePage('confirm', options);

const button = (name: RegExp) => screen.getByRole('button', { name });
const confirmButton = () =>
  actionBar().getByRole('button', { name: '日程を確定' });
/** 案内は保存中の表示が戻るより先に開く。戻る前に閉じると、押せないボタンにはフォーカスが戻らない */
const waitForConfirmEnabled = () =>
  waitFor(() =>
    expect(
      screen.getByRole('button', { name: '日程を確定', hidden: true }),
    ).toBeEnabled(),
  );
const region = (name: string | RegExp) =>
  within(screen.getByRole('region', { name }));
const recommendations = () => region('おすすめ候補');
/** 「選択中の日程」に並ぶ時間帯 */
const selected = () =>
  region('選択中の日程')
    .queryAllByRole('button', { name: /を削除$/ })
    .map((remove) => remove.getAttribute('aria-label')?.replace('を削除', ''));

const TIME = /\d+\/\d+ \(.\) \d\d:\d\d〜(?:\d+\/\d+ \(.\) )?\d\d:\d\d/g;
/** おすすめ候補ごとの時間帯。表示の順に並ぶ */
const candidateTimes = (scope = recommendations()) =>
  scope
    .queryAllByRole('button')
    .map((candidate) => candidate.textContent?.match(TIME)?.join(' + '));
const candidate = (...times: string[]) => {
  const found = recommendations()
    .getAllByRole('button')
    .find(
      ({ textContent }) => textContent?.match(TIME)?.join() === times.join(),
    );
  if (!found) throw new Error(`候補がありません: ${times.join(' + ')}`);
  return found;
};

const addTimeBlock = async (start: string, end: string) => {
  const editor = region('日程を追加');
  fireEvent.change(editor.getByLabelText('開始'), {
    target: { value: `2026-${start}` },
  });
  fireEvent.change(editor.getByLabelText('終了'), {
    target: { value: `2026-${end}` },
  });
  await userEvent.click(editor.getByRole('button', { name: '追加' }));
};

/** ログインの案内と上部の知らせを出す、アプリの外枠 */
const Wrapper = ({ children }: PropsWithChildren) => (
  <AuthPromptProvider>
    {children}
    <SystemMessage />
  </AuthPromptProvider>
);

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-10T12:00+09:00'));
  return () => {
    vi.useRealTimers();
    Reflect.deleteProperty(window, 'navigation');
    vi.resetAllMocks();
  };
});

describe('日程の確定画面の集計', () => {
  it(
    '提出した人数と全体の人数を出し、未提出の人がいれば名前を添える',
    { meta: { criteria: ['sessions.schedule.confirm.submission-status'] } },
    async () => {
      await open({
        submissions: [
          [HOST, '12-12T19:00', '12-12T22:00'],
          [SPECTATOR, '12-13T19:00', '12-13T22:00'],
        ],
      });
      const status = () =>
        screen.getByText(/^スケジュールの提出 \d/).parentElement?.textContent;
      expect(status()).toContain('スケジュールの提出 2 / 4人');
      expect(status()).toContain('げん');
      expect(status()).toContain('みな');
      expect(status()).not.toMatch(/あき|かい/);

      await open({
        submissions: submittedByAll(['12-12T19:00', '12-12T22:00']),
      });
      expect(status()).toContain('スケジュールの提出 4 / 4人');
      expect(status()).not.toMatch(/あき|げん|みな|かい/);
    },
  );

  it(
    'カレンダーの日に、観戦者を除いて参加できる人数の段階を印と文字で付ける',
    { meta: { criteria: ['sessions.schedule.confirm.calendar-count'] } },
    async () => {
      const time = ['19:00', '22:00'] as const;
      const on = (date: string, ...userIds: string[]) =>
        userIds.map(
          (userId) =>
            [userId, `12-${date}T${time[0]}`, `12-${date}T${time[1]}`] as const,
        );
      await open({
        submissions: [
          ...on('12', PLAYER, SPECTATOR),
          ...on('13', PLAYER, GM),
          ...on('14', PLAYER, GM, HOST),
          ...on('15', SPECTATOR),
        ],
      });

      for (const [date, level, label] of [
        ['12', '1', '1人以上 必須参加者1/3人が参加可能'],
        ['13', '2', '半数以上 必須参加者2/3人が参加可能'],
        ['14', '3', '全員 必須参加者3/3人が参加可能'],
      ] as const) {
        expect(button(new RegExp(`^12月${date}日 ${label}$`))).toHaveAttribute(
          'data-level',
          level,
        );
      }
      expect(button(/12月15日/)).toHaveAttribute('data-level', '0');
      expect(
        screen.getByRole('list', { name: '参加できる必須参加者の凡例' })
          .textContent,
      ).toBe('1人以上半数以上全員');
    },
  );

  it(
    '日を選ぶと、その日に始まる時間帯が人ごとに並び、観戦者を除く全員がそろう時間が出る',
    { meta: { criteria: ['sessions.schedule.confirm.day-timeline'] } },
    async () => {
      const user = userEvent.setup();
      await open({
        submissions: [
          [HOST, '12-12T18:00', '12-12T22:00'],
          [GM, '12-12T19:00', '12-12T23:00'],
          [PLAYER, '12-12T17:00', '12-12T21:00'],
          [SPECTATOR, '12-12T20:00', '12-12T21:00'],
          // 前の日に始まった時間帯は、日をまたいでいてもこの日には並ばない
          [PLAYER, '12-11T22:00', '12-12T02:00'],
        ],
      });
      const bars = () =>
        region(/の参加できる時間$/)
          .getAllByRole('img')
          .map((bar) => bar.getAttribute('aria-label'));

      await user.click(button(/12月12日/));
      expect(bars()).toEqual([
        '全員（必須） 19:00から21:00',
        'あき 18:00から22:00',
        'げん 19:00から23:00',
        'みな 17:00から21:00',
        'かい 観戦 20:00から21:00',
      ]);

      await user.click(button(/12月11日/));
      expect(bars()).toEqual(['みな 22:00から翌2:00']);
    },
  );

  it(
    '辞退した人が提出していた時間帯は、参加者の並びの一番下に「辞退」と添えて出る',
    { meta: { criteria: ['sessions.schedule.recommend.withdrawn-shown'] } },
    async () => {
      await open({
        submissions: [
          ...submittedByAll(['12-12T19:00', '12-12T22:00']),
          [WITHDRAWN, '12-12T20:00', '12-12T23:00'],
          [PENDING, '12-12T20:00', '12-12T23:00'],
        ],
      });

      const timeline = region(/の参加できる時間$/);
      expect(
        timeline
          .getAllByRole('img')
          .map((bar) => bar.getAttribute('aria-label')),
      ).toEqual([
        '全員（必須） 19:00から22:00',
        'あき 19:00から22:00',
        'げん 19:00から22:00',
        'みな 19:00から22:00',
        'かい 観戦 19:00から22:00',
        'はる 辞退 20:00から23:00',
      ]);
      expect(timeline.getByText('辞退')).toBeVisible();
    },
  );

  it(
    '辞退した人と承認されていない人のスケジュールは、集計にもおすすめ候補にも使わない',
    { meta: { criteria: ['sessions.schedule.recommend.members-only'] } },
    async () => {
      await open({
        submissions: [
          ...submittedByAll(['12-12T19:00', '12-12T22:00']),
          ...[WITHDRAWN, PENDING].flatMap(
            (userId) =>
              [
                [userId, '12-12T20:00', '12-12T21:00'],
                [userId, '12-13T19:00', '12-13T22:00'],
              ] as const,
          ),
        ],
      });

      expect(screen.getByText(/^スケジュールの提出 \d/)).toHaveTextContent(
        'スケジュールの提出 4 / 4人',
      );
      expect(button(/12月12日/)).toHaveAccessibleName(
        '12月12日 全員 必須参加者3/3人が参加可能',
      );
      expect(button(/12月13日/)).toHaveAttribute('data-level', '0');
      expect(
        screen.getByRole('img', { name: '全員（必須） 19:00から22:00' }),
      ).toBeVisible();
      expect(candidateTimes()).toEqual(['12/12 (土) 19:00〜22:00']);
    },
  );
});

describe('日程の確定画面の操作', () => {
  it(
    'おすすめ候補を押すと選択中の日程に加わって選択済みになり、もう一度押すと外れる',
    { meta: { criteria: ['sessions.schedule.confirm.recommend-toggle'] } },
    async () => {
      const user = userEvent.setup();
      await open({
        submissions: submittedByAll(
          ['12-12T13:00', '12-12T15:00'],
          ['12-12T19:00', '12-12T22:00'],
        ),
      });
      const pair = () =>
        candidate('12/12 (土) 13:00〜15:00', '12/12 (土) 19:00〜22:00');
      expect(pair()).toHaveAttribute('aria-pressed', 'false');

      await user.click(pair());
      expect(pair()).toHaveAttribute('aria-pressed', 'true');
      expect(selected()).toEqual([
        '12/12 (土) 13:00から15:00',
        '12/12 (土) 19:00から22:00',
      ]);

      await user.click(pair());
      expect(pair()).toHaveAttribute('aria-pressed', 'false');
      expect(selected()).toEqual([]);
    },
  );

  it(
    '選択中の日程と重なる候補は、理由を出して加えない',
    { meta: { criteria: ['sessions.schedule.confirm.recommend-overlap'] } },
    async () => {
      const user = userEvent.setup();
      await open({
        submissions: submittedByAll(['12-12T19:00', '12-12T22:00']),
        confirmed: [['12-12T21:00', '12-13T00:00']],
      });
      const before = selected();
      expect(before).toHaveLength(1);

      await user.click(candidate('12/12 (土) 19:00〜22:00'));

      expect(recommendations().getByRole('alert').textContent).toBe(
        '選択中の日程と時間が重複するため、この候補は追加できません',
      );
      expect(selected()).toEqual(before);
      expect(candidate('12/12 (土) 19:00〜22:00')).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    },
  );

  it(
    'おすすめ候補に無い時間帯も、日と時刻を選んで選択中の日程に加えられる',
    { meta: { criteria: ['sessions.schedule.confirm.free-add'] } },
    async () => {
      const user = userEvent.setup();
      await open({
        submissions: submittedByAll(['12-12T19:00', '12-12T22:00']),
      });

      await user.click(button(/12月20日/));
      expect(region('日程を追加').getByLabelText('開始')).toHaveValue(
        '2026-12-20T09:00',
      );
      await addTimeBlock('12-20T13:00', '12-20T17:00');

      await waitFor(() =>
        expect(selected()).toEqual(['12/20 (日) 13:00から17:00']),
      );
    },
  );

  it(
    'おすすめ候補が無いときは、提出した人数を出し、全員が提出していれば時間がそろわないことを伝える',
    { meta: { criteria: ['sessions.schedule.confirm.submission-progress'] } },
    async () => {
      const progress = () =>
        recommendations().queryByRole('progressbar', {
          name: 'スケジュールの提出',
        });
      const noCommonTime = '参加できる時間がそろう候補はありません';
      for (const { submissions, count } of [
        { submissions: [], count: 0 },
        {
          submissions: [[PLAYER, '12-12T19:00', '12-12T22:00']],
          count: 1,
        },
      ] as const) {
        await open({ submissions });
        expect(
          recommendations().getByText(`提出 ${count} / 4人`),
        ).toBeVisible();
        expect(progress()).toHaveAttribute('aria-valuenow', String(count));
        expect(progress()).toHaveAttribute('aria-valuemax', '4');
        expect(recommendations().queryByText(noCommonTime)).toBeNull();
        expect(candidateTimes()).toEqual([]);
      }

      await open({
        submissions: [HOST, GM, PLAYER, SPECTATOR].map(
          (userId, index) =>
            [
              userId,
              `12-1${index + 1}T19:00`,
              `12-1${index + 1}T22:00`,
            ] as const,
        ),
      });
      expect(recommendations().getByText('提出 4 / 4人')).toBeVisible();
      expect(recommendations().getByText(noCommonTime)).toBeVisible();

      await open({
        submissions: submittedByAll(['12-12T19:00', '12-12T22:00']),
      });
      expect(progress()).toBeNull();
    },
  );

  it(
    '選択中の合計時間を最低プレイ時間と比べた結果を出す',
    { meta: { criteria: ['sessions.schedule.confirm.playtime-badge'] } },
    async () => {
      const threeHours = [['12-12T19:00', '12-12T22:00']] as const;
      const twoDays = [
        ['12-12T19:00', '12-12T21:00'],
        ['12-13T19:00', '12-13T20:00'],
      ] as const;
      const labels = ['最低時間達成', '時間不足', '最低時間未設定', '未選択'];
      for (const [confirmed, minPlaytime, expected] of [
        [threeHours, 180, '最低時間達成'],
        [twoDays, 180, '最低時間達成'],
        [threeHours, 181, '時間不足'],
        [threeHours, null, '最低時間未設定'],
        [[], 180, '未選択'],
        [[], null, '未選択'],
      ] as const) {
        await open({ confirmed, minPlaytime });
        expect(
          labels.filter((label) => actionBar().queryByText(label)),
        ).toEqual([expected]);
      }
    },
  );

  it(
    '最低プレイ時間に足りなくても確定でき、確定が終わるとその旨が出る',
    {
      meta: {
        criteria: [
          'sessions.schedule.confirm.save',
          'sessions.schedule.confirm.short-allowed',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      confirmAction.mockResolvedValue(ok([CONFIRMED_ROW]));
      await open({ minPlaytime: 180 });
      await addTimeBlock('12-12T19:00', '12-12T20:00');
      expect(await actionBar().findByText('時間不足')).toBeVisible();

      await user.click(confirmButton());

      expect(
        await actionBar().findByText('確定日程を保存しました。'),
      ).toBeVisible();
      expect(confirmAction).toHaveBeenCalledExactlyOnceWith(
        sessionId,
        {
          timeBlocks: [
            { startAt: toUtc('12-12T19:00'), endAt: toUtc('12-12T20:00') },
          ],
          lastSavedAt: null,
        },
        false,
      );

      // 続けて確定するときは、いまの確定を最後の保存として送る
      await waitFor(() => expect(confirmButton()).toBeEnabled());
      await user.click(confirmButton());
      await waitFor(() =>
        expect(confirmAction).toHaveBeenLastCalledWith(
          sessionId,
          expect.objectContaining({ lastSavedAt: CONFIRMED_ROW.updatedAt }),
          false,
        ),
      );
    },
  );

  it(
    '応答が途切れると裏で送り直して確定したことを伝え、それでも届かなければ、確認できなかったことを伝えて日程を残す',
    {
      meta: {
        criteria: [
          'sessions.schedule.error.answer-lost',
          'sessions.schedule.error.no-answer',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const lost = new TypeError('Failed to fetch');
      confirmAction
        .mockRejectedValueOnce(lost)
        .mockResolvedValue(ok([CONFIRMED_ROW]));
      await open();
      await addTimeBlock('12-12T19:00', '12-12T22:00');
      await user.click(confirmButton());
      expect(
        await actionBar().findByText('確定日程を保存しました。'),
      ).toBeVisible();
      const [first = [], second = []]: unknown[][] = confirmAction.mock.calls;
      expect(second).toEqual([...first.slice(0, -1), true]);
      expect(screen.queryByText(/ませんでした/)).toBeNull();

      await waitFor(() => expect(confirmButton()).toBeEnabled());
      const before = selected();
      confirmAction.mockRejectedValue(lost);
      await user.click(confirmButton());
      expect(
        await actionBar().findByText(
          'サーバーに接続できず、日程を確定できたか確認できませんでした',
        ),
      ).toBeVisible();
      expect(selected()).toEqual(before);
      await waitFor(() => expect(confirmButton()).toBeEnabled());
    },
  );

  it(
    '日程を選んでいない間と確定を待つ間は、確定を押せない',
    { meta: { criteria: ['sessions.schedule.confirm.button-disabled'] } },
    async () => {
      const user = userEvent.setup();
      const response =
        Promise.withResolvers<Awaited<ReturnType<typeof confirmAction>>>();
      confirmAction.mockReturnValue(response.promise);
      await open();
      expect(selected()).toEqual([]);
      expect(confirmButton()).toBeDisabled();

      await addTimeBlock('12-12T19:00', '12-12T22:00');
      await waitFor(() => expect(confirmButton()).toBeEnabled());
      await user.click(confirmButton());
      expect(
        await actionBar().findByRole('button', { name: '確定中...' }),
      ).toBeDisabled();

      response.resolve(ok([]));
      // ほかのテストと同時に流すと、処理が終わるまで既定の1秒を超えることがある
      await waitFor(() => expect(confirmButton()).toBeEnabled(), {
        timeout: 5000,
      });
    },
  );

  it(
    '選択中の日程と重なる時間帯は、理由を出して加えない',
    { meta: { criteria: ['sessions.schedule.error.confirm-input-overlap'] } },
    async () => {
      await open({ confirmed: [['12-12T19:00', '12-12T22:00']] });
      const before = selected();
      expect(before).toHaveLength(1);

      for (const [start, end] of [
        ['12-12T21:30', '12-12T23:00'],
        ['12-12T19:00', '12-12T22:00'],
      ] as const) {
        await addTimeBlock(start, end);
        expect(
          (await region('日程を追加').findByRole('alert')).textContent,
        ).toBe('選択中の日程と時間が重複しています');
        expect(selected()).toEqual(before);
      }
    },
  );

  it(
    'ログインが切れていたら案内を開き、確認なしで離れられ、ログインし直すと選んだ日程が戻って確定できる',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#schedule-confirm',
          'common.login-expired.restore#schedule-confirm',
          'common.login-expired.focus#schedule-confirm',
          'common.login-expired.discard#schedule-confirm',
          'common.login-expired.leave',
        ],
      },
    },
    async () => {
      confirmAction.mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      blurDisabledElements();
      const user = userEvent.setup();
      await open({ Wrapper });
      await addTimeBlock('12-12T13:00', '12-12T16:00');
      const added = selected();
      expect(added).toHaveLength(1);
      expect(closeTab()).toBe(false);
      await user.click(confirmButton());

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        'ログインが切れたため、日程を確定できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
      );
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      // ログインの画面へ移るのを、保存していない変更の確認で止めない
      expect(closeTab()).toBe(true);
      await waitForConfirmEnabled();
      await closeLoginPrompt(user);
      await waitFor(() => expect(selected()).toEqual(added));
      await waitFor(() => expect(confirmButton()).toHaveFocus());

      await open({ Wrapper });
      await waitFor(() => expect(selected()).toEqual(added));
      expect(
        screen.getByText('ログインの前に入力していた内容を戻しました'),
      ).toBeInTheDocument();
      expect(closeTab()).toBe(false);

      // もう一度切れても、同じ画面のままログインし直して保存できれば、残した入力は消える
      confirmAction.mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await user.click(confirmButton());
      await waitForConfirmEnabled();
      await closeLoginPrompt(user);
      expect(window.localStorage.length).toBeGreaterThan(0);
      await waitFor(() => expect(confirmButton()).toHaveFocus());
      confirmAction.mockResolvedValueOnce(ok([CONFIRMED_ROW]));
      await user.click(confirmButton());
      await screen.findByText('確定日程を保存しました。');
      expect(window.localStorage).toHaveLength(0);
      const [first, second, third] = confirmAction.mock.calls;
      expect(second).toEqual(first);
      expect(third).toEqual(first);
      await open({ Wrapper });
      expect(selected()).toEqual([]);
    },
  );

  it(
    'その間に確定日程が変わっていたら、選んだ日程を戻すときに確かめるよう伝える',
    { meta: { criteria: ['common.login-expired.changed-note'] } },
    async () => {
      confirmAction.mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await open({ Wrapper });
      await addTimeBlock('12-12T13:00', '12-12T16:00');
      const added = selected();
      await userEvent.click(confirmButton());
      await screen.findByRole('dialog');

      await open({ Wrapper, confirmed: [['12-13T19:00', '12-13T20:00']] });

      expect(
        await screen.findByText(
          'ログインの前に入力していた内容を戻しました。確定日程はその間に変わっています。確かめてから確定してください',
        ),
      ).toBeInTheDocument();
      expect(selected()).toEqual(added);
    },
  );

  it(
    '確定に失敗すると理由が出て、選択は残り、もう一度確定できる',
    { meta: { criteria: ['sessions.schedule.error.confirm-failed'] } },
    async () => {
      const user = userEvent.setup();
      confirmAction
        .mockResolvedValueOnce(
          err({ message: '準備中フェーズでのみ日程を確定できます' }),
        )
        .mockResolvedValueOnce(ok([]));
      await open({ confirmed: [['12-12T19:00', '12-12T22:00']] });
      const before = selected();
      await user.click(confirmButton());

      expect((await actionBar().findByRole('alert')).textContent).toBe(
        '日程を確定できませんでした。準備中フェーズでのみ日程を確定できます',
      );
      expect(selected()).toEqual(before);

      await waitFor(() => expect(confirmButton()).toBeEnabled());
      await user.click(confirmButton());
      expect(
        await actionBar().findByText('確定日程を保存しました。'),
      ).toBeVisible();
      expect(confirmAction.mock.calls[1]).toEqual(confirmAction.mock.calls[0]);
    },
  );

  it(
    '日程を変えたまま離れようとすると確認が出て、取りやめると選択ごと残る',
    { meta: { criteria: ['sessions.schedule.confirm.leave-guard'] } },
    async () => {
      const user = userEvent.setup();
      const browser = stubNavigation();
      confirmAction.mockResolvedValue(ok([]));
      await open({ confirmed: [['12-12T19:00', '12-12T22:00']] });
      expect(closeTab()).toBe(true);

      await addTimeBlock('12-13T19:00', '12-13T22:00');
      await waitFor(() => expect(selected()).toHaveLength(2));
      const changed = selected();

      await expectToStayWhenCanceled(browser, [router.push, browser.go]);
      expect(selected()).toEqual(changed);

      // 戻るを選び直すと、止めた行き先へ戻る
      browser.navigate({ navigationType: 'traverse', delta: -2 });
      await discardAndLeave();
      expect(browser.go).toHaveBeenCalledExactlyOnceWith(-2);
      cleanup();

      // リンクを使わない移動も、選び直すと止めた処理を続ける
      await open({ confirmed: [['12-12T19:00', '12-12T22:00']] });
      const leaveByMenu = vi.fn();
      expect(canLeave(leaveByMenu)).toBe(true);
      await addTimeBlock('12-13T19:00', '12-13T22:00');
      await waitFor(() => expect(canLeave(leaveByMenu)).toBe(false));
      await discardAndLeave();
      expect(leaveByMenu).toHaveBeenCalledOnce();
      cleanup();

      // 確定し終えたら止めない
      await open({ confirmed: [['12-12T19:00', '12-12T22:00']] });
      await addTimeBlock('12-13T19:00', '12-13T22:00');
      await waitFor(() => expect(closeTab()).toBe(false));
      await user.click(confirmButton());
      await actionBar().findByText('確定日程を保存しました。');
      expect(closeTab()).toBe(true);
    },
  );

  it('過ぎた時間帯は理由を出して加えず、確定済みのものは外しても戻せる', async () => {
    const user = userEvent.setup();
    await open({
      submissions: submittedByAll(['12-10T13:00', '12-10T16:00']),
      confirmed: [['12-09T19:00', '12-09T22:00']],
    });

    await addTimeBlock('12-10T10:00', '12-10T15:00');
    expect((await region('日程を追加').findByRole('alert')).textContent).toBe(
      '過ぎた時間帯は追加できません',
    );
    // 画面を開いている間に始まった候補。理由は、押した候補の行に出る
    vi.setSystemTime(new Date('2026-12-10T13:10+09:00'));
    const started = candidate('12/10 (木) 13:00〜16:00');
    await user.click(started);
    expect(recommendations().getByRole('alert').textContent).toBe(
      '過ぎた時間帯は追加できません',
    );
    expect(started.closest('li')).toContainElement(
      recommendations().getByRole('alert'),
    );
    expect(selected()).toEqual(['12/9 (水) 19:00から22:00']);

    await user.click(
      region('選択中の日程').getByRole('button', { name: /を削除$/ }),
    );
    expect(selected()).toEqual([]);
    await addTimeBlock('12-09T19:00', '12-09T22:00');
    await waitFor(() =>
      expect(selected()).toEqual(['12/9 (水) 19:00から22:00']),
    );
  });
});

describe('おすすめ候補の並び', () => {
  it(
    '観戦者を含む全員がそろう候補を先に、必須の人だけがそろう候補をその後に見出しを付けて分ける',
    {
      meta: {
        criteria: [
          'sessions.schedule.recommend.group-title',
          'sessions.schedule.recommend.groups',
        ],
      },
    },
    async () => {
      const longForRequired = [HOST, GM, PLAYER].map(
        (userId) => [userId, '12-12T10:00', '12-12T18:00'] as const,
      );
      await open({
        minPlaytime: null,
        submissions: [
          ...longForRequired,
          ...submittedByAll(['12-13T19:00', '12-13T20:00']),
        ],
      });

      const titles = [
        '全ユーザー参加できる候補',
        '観戦者を除けば参加できる候補',
      ];
      expect(
        recommendations()
          .getAllByRole('heading', { level: 3 })
          .map((heading) => heading.textContent),
      ).toEqual(titles);
      const [all, required] = titles.map((name) =>
        candidateTimes(within(recommendations().getByRole('list', { name }))),
      );
      expect(all).toEqual(['12/13 (日) 19:00〜20:00']);
      expect(required).toEqual([
        '12/12 (土) 10:00〜18:00',
        '12/12 (土) 10:00〜18:00 + 12/13 (日) 19:00〜20:00',
      ]);
    },
  );

  it(
    '1つの時間帯の候補は、最低プレイ時間を満たすもの、長いもの、開始が早いものの順に並ぶ',
    { meta: { criteria: ['sessions.schedule.recommend.single-order'] } },
    async () => {
      await open({
        minPlaytime: 180,
        submissions: submittedByAll(
          ['12-12T10:00', '12-12T11:00'],
          ['12-14T10:00', '12-14T13:00'],
          ['12-13T10:00', '12-13T13:00'],
          ['12-15T10:00', '12-15T15:00'],
          ['12-16T10:00', '12-16T12:00'],
        ),
      });

      expect(candidateTimes().slice(0, 5)).toEqual([
        '12/15 (火) 10:00〜15:00',
        '12/13 (日) 10:00〜13:00',
        '12/14 (月) 10:00〜13:00',
        '12/16 (水) 10:00〜12:00',
        '12/12 (土) 10:00〜11:00',
      ]);
    },
  );

  const combos = () => candidateTimes().filter((time) => time?.includes(' + '));

  it(
    '組み合わせは最低プレイ時間以上のものだけを、件数・同じ日・間・日数・合計・開始の順に並べる',
    { meta: { criteria: ['sessions.schedule.recommend.combo'] } },
    async () => {
      const [a, b, c, d] = [
        '12/12 (土) 10:00〜12:00',
        '12/12 (土) 13:00〜15:00',
        '12/13 (日) 10:00〜12:30',
        '12/14 (月) 10:00〜11:00',
      ];
      const submissions = submittedByAll(
        ['12-12T10:00', '12-12T12:00'],
        ['12-12T13:00', '12-12T15:00'],
        ['12-13T10:00', '12-13T12:30'],
        ['12-14T10:00', '12-14T11:00'],
      );
      // d を含む2件の組は、合計が4時間に足りない
      await open({ minPlaytime: 240, submissions });
      expect(combos()).toEqual([
        `${a} + ${b}`,
        `${b} + ${c}`,
        `${a} + ${c}`,
        `${a} + ${b} + ${c}`,
        `${b} + ${c} + ${d}`,
        `${a} + ${c} + ${d}`,
        `${a} + ${b} + ${d}`,
        `${a} + ${b} + ${c} + ${d}`,
      ]);

      await open({ minPlaytime: null, submissions });
      expect(combos()).toContain(`${c} + ${d}`);

      // 1時間ずつの5件は、すべて足さないと5時間に届かない
      await open({
        minPlaytime: 300,
        submissions: submittedByAll(
          ['12-12T10:00', '12-12T11:00'],
          ['12-12T12:00', '12-12T13:00'],
          ['12-12T14:00', '12-12T15:00'],
          ['12-12T16:00', '12-12T17:00'],
          ['12-12T18:00', '12-12T19:00'],
        ),
      });
      expect(candidateTimes()).toHaveLength(5);
      expect(combos()).toEqual([]);

      // 前の条件が同じ2組を、次の条件だけで比べる
      const pairs = [
        {
          name: '同じ日に収まる方が、間が長くても先',
          first: ['12-14T10:00', '12-14T11:00', '12-14T20:00', '12-14T21:00'],
          second: ['12-12T22:00', '12-12T23:00', '12-13T01:00', '12-13T02:00'],
        },
        {
          name: '日数が少ない方が、合計が短くても先',
          first: ['12-20T22:00', '12-20T23:00', '12-21T01:00', '12-21T02:00'],
          second: ['12-12T22:00', '12-13T20:00', '12-13T22:00', '12-14T01:00'],
        },
        {
          // 1件ずつの長さでは後の組の方が長い
          name: '合計が長い方が、開始が遅くても先',
          first: ['12-14T10:00', '12-14T12:00', '12-14T13:00', '12-14T15:00'],
          second: ['12-12T10:00', '12-12T13:00', '12-12T14:00', '12-12T14:30'],
        },
        {
          name: '開始が早い方が先',
          first: ['12-12T10:00', '12-12T11:00', '12-12T12:00', '12-12T13:00'],
          second: ['12-14T10:00', '12-14T11:00', '12-14T12:00', '12-14T13:00'],
        },
      ] as const;
      for (const { name, first, second } of pairs) {
        await open({
          minPlaytime: null,
          submissions: submittedByAll(
            [second[0], second[1]],
            [second[2], second[3]],
            [first[0], first[1]],
            [first[2], first[3]],
          ),
        });
        const startsOn = (value: string) => `12/${value.slice(3, 5)} `;
        expect(
          combos()
            .slice(0, 2)
            .map((time) => time?.slice(0, 6)),
          name,
        ).toEqual([startsOn(first[0]), startsOn(second[0])]);
      }
    },
  );

  it(
    '1つの時間帯の候補をすべて並べたあとに、上位10件から作った組み合わせを10件まで並べる',
    { meta: { criteria: ['sessions.schedule.recommend.combo-limit'] } },
    async () => {
      const long = Array.from({ length: 10 }, (_, index) => {
        const date = `12-${12 + index}`;
        return [`${date}T10:00`, `${date}T13:00`] as const;
      });
      // 短いので上位10件に入らない。同じ日で間が短く、組にできれば先頭に来る2件
      await open({
        minPlaytime: null,
        submissions: submittedByAll(
          ...long,
          ['12-25T10:00', '12-25T11:00'],
          ['12-25T11:30', '12-25T12:30'],
        ),
      });

      const times = candidateTimes();
      expect(times).toHaveLength(22);
      expect(
        times.slice(0, 12).filter((time) => time?.includes(' + ')),
      ).toEqual([]);
      expect(combos()).toHaveLength(10);
      expect(times.slice(12)).toEqual(combos());
      expect(combos().filter((time) => time?.includes('12/25'))).toEqual([]);
    },
  );

  it(
    '候補に、当てはまる理由と時間を出す',
    { meta: { criteria: ['sessions.schedule.recommend.reasons'] } },
    async () => {
      await open({
        minPlaytime: 180,
        submissions: [
          ...submittedByAll(
            ['12-12T10:00', '12-12T13:00'],
            ['12-12T14:00', '12-12T16:00'],
          ),
          ...[HOST, GM, PLAYER].map(
            (userId) => [userId, '12-13T10:00', '12-13T12:00'] as const,
          ),
        ],
      });
      const reasons = (...times: string[]) =>
        candidate(...times).lastElementChild?.textContent;
      const [long, short, required] = [
        '12/12 (土) 10:00〜13:00',
        '12/12 (土) 14:00〜16:00',
        '12/13 (日) 10:00〜12:00',
      ] as const;

      expect(reasons(long)).toBe(
        '1回で最低プレイ時間を満たす・全ユーザー参加可・共通 3時間',
      );
      expect(reasons(short)).toBe('全ユーザー参加可・共通 2時間');
      expect(reasons(required)).toBe('観戦者を除けば全員参加可・共通 2時間');
      expect(reasons(long, short)).toBe(
        '2件で最低プレイ時間を満たす・同日で完結・全ユーザー参加可・合計 5時間',
      );
      expect(reasons(long, short, required)).toBe(
        '3件で最低プレイ時間を満たす・観戦者を除けば全員参加可・合計 7時間',
      );
    },
  );

  it(
    '「同日で完結」は、すべての時間帯が日本時間で同じ日に収まる組にだけ付く',
    { meta: { criteria: ['sessions.schedule.recommend.same-day-jst'] } },
    async () => {
      await open({
        minPlaytime: null,
        submissions: submittedByAll(
          // UTC では前の日と当日に分かれる
          ['12-12T08:00', '12-12T08:30'],
          ['12-12T10:00', '12-12T11:00'],
          // UTC では同じ日に収まる
          ['12-12T22:00', '12-12T23:00'],
          ['12-13T01:00', '12-13T02:00'],
        ),
      });
      const [early, morning, night, midnight] = [
        '12/12 (土) 08:00〜08:30',
        '12/12 (土) 10:00〜11:00',
        '12/12 (土) 22:00〜23:00',
        '12/13 (日) 01:00〜02:00',
      ] as const;

      expect(candidate(early, morning)).toHaveTextContent('同日で完結');
      expect(candidate(early, morning, night)).toHaveTextContent('同日で完結');
      expect(candidate(night, midnight)).not.toHaveTextContent('同日で完結');

      // 始まる日は同じでも、終わりが次の日になる
      await open({
        minPlaytime: null,
        submissions: submittedByAll(
          ['12-12T13:00', '12-12T15:00'],
          ['12-12T22:00', '12-13T02:00'],
        ),
      });
      expect(
        candidate(
          '12/12 (土) 13:00〜15:00',
          '12/12 (土) 22:00〜12/13 (日) 02:00',
        ),
      ).not.toHaveTextContent('同日で完結');
    },
  );
});

describe('日程の再調整中の確定画面', () => {
  it(
    '遊んだ日程として残した日程が、選択中の日程に入っている',
    { meta: { criteria: ['sessions.schedule.reschedule.played-preselected'] } },
    async () => {
      await open({
        isRescheduling: true,
        confirmed: [['12-05T19:00', '12-05T22:00']],
        submissions: submittedByAll(['12-19T19:00', '12-19T22:00']),
      });

      expect(selected()).toEqual(['12/5 (土) 19:00から22:00']);
      // 過ぎた日ではなく、これから決める日を選んだ状態で開く
      await waitFor(() =>
        expect(region('日程を追加').getByLabelText('開始')).toHaveDisplayValue(
          /^2026-12-19T/,
        ),
      );
    },
  );

  it('遊んだ日だけが残り、おすすめ候補が無ければ、今日を選んだ状態で開く', async () => {
    await open({
      isRescheduling: true,
      confirmed: [['12-05T19:00', '12-05T22:00']],
      submissions: submittedByAll(['12-05T19:00', '12-05T22:00']),
    });

    await waitFor(() =>
      expect(region('日程を追加').getByLabelText('開始')).toHaveDisplayValue(
        /^2026-12-10T/,
      ),
    );
  });

  it('おすすめ候補に、過ぎた時間を含めない', async () => {
    vi.setSystemTime(new Date('2026-12-10T12:10+09:00'));
    await open({
      submissions: submittedByAll(
        ['12-09T19:00', '12-09T22:00'],
        // いま続いている時間帯は、次の区切りから使える
        ['12-10T11:00', '12-10T16:00'],
        ['12-19T19:00', '12-19T22:00'],
      ),
    });

    const times = candidateTimes();
    expect(times).toContain('12/10 (木) 12:30〜16:00');
    expect(times).toContain('12/19 (土) 19:00〜22:00');
    expect(times.join()).not.toMatch(/12\/9|11:00/);
  });
});
