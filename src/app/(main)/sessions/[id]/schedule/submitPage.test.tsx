import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveAvailabilityTimeBlocksAction } from './availability/actions';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import {
  actionBar,
  closeTab,
  discardAndLeave,
  expectToStayWhenCanceled,
  GM,
  openSchedulePage,
  PENDING,
  PLAYER,
  SPECTATOR,
  sessionId,
  stubNavigation,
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
    user: { userId: 'id-みな' },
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
vi.mock('./availability/actions', () => ({
  saveAvailabilityTimeBlocksAction: vi.fn(),
}));

vi.setConfig({ testTimeout: 15_000 });

const saveAction = vi.mocked(saveAvailabilityTimeBlocksAction);
const SAVED_ROW = {
  availabilityTimeBlockId: 'saved',
  sessionId,
  userId: PLAYER,
  startAt: toUtc('12-12T13:00'),
  endAt: toUtc('12-12T16:00'),
  createdAt: toUtc('12-10T12:00'),
  updatedAt: toUtc('12-10T12:00'),
};

const open = (options: Parameters<typeof openSchedulePage>[1] = {}) =>
  openSchedulePage('submit', { viewerId: PLAYER, ...options });

const day = (name: RegExp) => screen.getByRole('button', { name });
const saveButton = () =>
  actionBar().getByRole('button', { name: '提出を保存' });
/** 案内は保存中の表示が戻るより先に開く。戻る前に閉じると、押せないボタンにはフォーカスが戻らない */
const waitForSaveEnabled = () =>
  waitFor(() =>
    expect(
      screen.getByRole('button', { name: '提出を保存', hidden: true }),
    ).toBeEnabled(),
  );
const others = () =>
  within(screen.getByRole('complementary', { name: '他の人のスケジュール' }));
/** 「あなたのスケジュール」に並ぶ時間帯 */
const mine = () =>
  screen
    .queryAllByRole('button', { name: /を削除$/ })
    .map((button) => button.getAttribute('aria-label')?.replace('を削除', ''));

const fill = (start: string, end: string) => {
  // 年を省くと 2026 年
  const withYear = (time: string) =>
    /^(\d{4}-|$)/.test(time) ? time : `2026-${time}`;
  fireEvent.change(screen.getByLabelText('開始', { exact: true }), {
    target: { value: withYear(start) },
  });
  fireEvent.change(screen.getByLabelText('終了', { exact: true }), {
    target: { value: withYear(end) },
  });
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

describe('スケジュールの提出画面', () => {
  it(
    'ログインが切れていたら案内を開き、確認なしで離れられ、ログインし直すと時間帯が戻って提出できる',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#schedule-submit',
          'common.login-expired.restore#schedule-submit',
          'common.login-expired.focus#schedule-submit',
          'common.login-expired.discard#schedule-submit',
          'common.login-expired.leave',
        ],
      },
    },
    async () => {
      saveAction.mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      blurDisabledElements();
      const user = userEvent.setup();
      await open({ Wrapper });
      await user.click(day(/12月12日/));
      fill('12-12T13:00', '12-12T16:00');
      await user.click(
        screen.getByRole('button', { name: 'スケジュールを追加' }),
      );
      const added = mine();
      expect(added).toHaveLength(1);
      expect(closeTab()).toBe(false);
      await user.click(saveButton());

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        'ログインが切れたため、スケジュールを保存できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
      );
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      // ログインの画面へ移るのを、保存していない変更の確認で止めない
      expect(closeTab()).toBe(true);
      await waitForSaveEnabled();
      await closeLoginPrompt(user);
      await waitFor(() => expect(mine()).toEqual(added));
      await waitFor(() => expect(saveButton()).toHaveFocus());

      await open({ Wrapper });
      await waitFor(() => expect(mine()).toEqual(added));
      expect(
        screen.getByText('ログインの前に入力していた内容を戻しました'),
      ).toBeInTheDocument();
      expect(closeTab()).toBe(false);

      // もう一度切れても、同じ画面のままログインし直して保存できれば、残した入力は消える
      saveAction.mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await user.click(saveButton());
      await waitForSaveEnabled();
      await closeLoginPrompt(user);
      expect(window.localStorage.length).toBeGreaterThan(0);
      await waitFor(() => expect(saveButton()).toHaveFocus());
      saveAction.mockResolvedValueOnce(ok([SAVED_ROW]));
      await user.click(saveButton());
      await screen.findByText('スケジュールを保存しました。');
      expect(window.localStorage).toHaveLength(0);
      const [first, second, third] = saveAction.mock.calls;
      expect(second).toEqual(first);
      expect(third).toEqual(first);
      await open({ Wrapper });
      expect(mine()).toEqual([]);
    },
  );

  it(
    'その間に保存済みのスケジュールが変わっていたら、時間帯を戻すときに確かめるよう伝え、その月を表示する',
    { meta: { criteria: ['common.login-expired.changed-note'] } },
    async () => {
      saveAction.mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await open({ Wrapper });
      fill('2027-01-12T13:00', '2027-01-12T16:00');
      await userEvent.click(
        screen.getByRole('button', { name: 'スケジュールを追加' }),
      );
      const added = mine();
      await userEvent.click(saveButton());
      await screen.findByRole('dialog');

      await open({
        Wrapper,
        submissions: [[PLAYER, '12-13T19:00', '12-13T20:00']],
      });

      expect(
        await screen.findByText(
          'ログインの前に入力していた内容を戻しました。保存済みのスケジュールはその間に変わっています。確かめてから保存してください',
        ),
      ).toBeInTheDocument();
      expect(mine()).toEqual(added);
      expect(screen.getByRole('grid', { name: /1月/ })).toBeInTheDocument();
    },
  );

  it('残した時間帯と違う内容を保存したあとは、残した内容に戻しても離れる前に確かめる', async () => {
    saveAction.mockResolvedValueOnce(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
    const user = userEvent.setup();
    const add = () =>
      user.click(screen.getByRole('button', { name: 'スケジュールを追加' }));
    await open({ Wrapper });
    await user.click(day(/12月12日/));
    fill('12-12T13:00', '12-12T16:00');
    await add();
    await user.click(saveButton());
    await closeLoginPrompt(user);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fill('12-12T19:00', '12-12T20:00');
    await add();
    saveAction.mockResolvedValueOnce(ok([SAVED_ROW]));
    await user.click(saveButton());
    await screen.findByText('スケジュールを保存しました。');
    expect(closeTab()).toBe(true);

    // 保存が終わるまで、削除のボタンは押せない
    const remove = day(/^12\/12 .*19:00.*を削除$/);
    await waitFor(() => expect(remove).toBeEnabled());
    await user.click(remove);

    expect(mine()).toHaveLength(1);
    expect(closeTab()).toBe(false);
  });

  it(
    'カレンダーで日を選び、時刻を選んで追加すると、自分の一覧に加わり未保存と出る',
    { meta: { criteria: ['sessions.schedule.submit.add'] } },
    async () => {
      const user = userEvent.setup();
      await open();
      expect(mine()).toEqual([]);

      await user.click(day(/12月12日/));
      expect(screen.getByLabelText('開始', { exact: true })).toHaveValue(
        '2026-12-12T09:00',
      );
      fill('12-12T19:30', '12-12T22:00');
      await user.click(day(/^スケジュールを追加$/));

      await waitFor(() =>
        expect(mine()).toEqual(['12/12 (土) 19:30から22:00']),
      );
      expect(actionBar().getByRole('status')).toHaveTextContent(
        '未保存の変更があります',
      );
    },
  );

  it(
    '自分の時間帯を削除すると、一覧から消えて未保存と出る',
    { meta: { criteria: ['sessions.schedule.submit.remove'] } },
    async () => {
      const user = userEvent.setup();
      await open({
        submissions: [
          [PLAYER, '12-12T13:00', '12-12T16:00'],
          [PLAYER, '12-13T13:00', '12-13T16:00'],
        ],
      });
      expect(actionBar().getByRole('status')).not.toHaveTextContent('未保存');

      await user.click(day(/^12\/12 .*を削除$/));

      expect(mine()).toEqual(['12/13 (日) 13:00から16:00']);
      expect(actionBar().getByRole('status')).toHaveTextContent(
        '未保存の変更があります',
      );
    },
  );

  it(
    '終了に翌日の時刻を選ぶと、日をまたぐ1つの時間帯になる',
    { meta: { criteria: ['sessions.schedule.submit.overnight'] } },
    async () => {
      const user = userEvent.setup();
      await open();

      fill('12-12T22:00', '12-13T02:00');
      await user.click(day(/^スケジュールを追加$/));

      await waitFor(() =>
        expect(mine()).toEqual(['12/12 (土) 22:00から12/13 (日) 02:00']),
      );
      expect(actionBar().getByText(/合計/).parentElement).toHaveTextContent(
        '合計 4時間 / 1件',
      );
    },
  );

  it(
    '今日より前の日は選べず、今日からは選べる',
    { meta: { criteria: ['sessions.schedule.submit.past-days'] } },
    async () => {
      const user = userEvent.setup();
      // 日本時間では10日になったばかりで、UTC ではまだ9日の時刻
      vi.setSystemTime(new Date('2026-12-10T00:30+09:00'));
      await open();

      expect(day(/12月9日/)).toBeDisabled();
      expect(day(/12月10日/)).toBeEnabled();
      await user.click(day(/12月31日/));
      expect(
        screen.getByRole('heading', { name: '12月31日（木）に追加' }),
      ).toBeVisible();
    },
  );

  it(
    '選んだ日の主催者とほかの確定した参加者が1人ずつ並び、時間帯か、無い理由が出る',
    { meta: { criteria: ['sessions.schedule.submit.others-visible'] } },
    async () => {
      const user = userEvent.setup();
      await open({
        submissions: [
          [GM, '12-12T19:00', '12-12T22:00'],
          [GM, '12-12T23:00', '12-13T01:00'],
          [SPECTATOR, '12-13T19:00', '12-13T22:00'],
        ],
      });

      await user.click(day(/12月12日/));
      const rows = () =>
        others()
          .getAllByRole('listitem')
          .map((row) => row.textContent);
      const byName = (name: string) =>
        rows().filter((text) => text?.includes(name));

      expect(rows()).toHaveLength(3);
      expect(byName('あき')).toEqual([
        expect.stringContaining('まだ提出していません'),
      ]);
      expect(byName('げん')).toEqual([
        expect.stringMatching(/19:00〜22:00.*23:00〜翌01:00/),
      ]);
      expect(byName('かい')).toEqual([
        expect.stringContaining('この日は参加できる時間がありません'),
      ]);

      await user.click(day(/12月13日/));
      expect(byName('げん')).toEqual([
        expect.stringContaining('この日は参加できる時間がありません'),
      ]);
      expect(byName('かい')).toEqual([expect.stringContaining('19:00〜22:00')]);
    },
  );

  it(
    '辞退した人が提出していた時間帯は、一番下に「辞退」と添えて並び、人数には入らない',
    { meta: { criteria: ['sessions.schedule.recommend.withdrawn-shown'] } },
    async () => {
      await open({
        submissions: [
          [GM, '12-12T19:00', '12-12T22:00'],
          [WITHDRAWN, '12-12T20:00', '12-12T23:00'],
          [PENDING, '12-12T20:00', '12-12T23:00'],
        ],
      });
      await userEvent.click(day(/12月12日/));

      const rows = others().getAllByRole('listitem');
      expect(rows).toHaveLength(4);
      expect(rows.at(-1)).toHaveTextContent(/はる.*20:00〜23:00.*辞退/);
      expect(others().queryByText('そら')).toBeNull();
      expect(others().getByText(/提出 1 \/ 3人/)).toBeVisible();
      // 参加している人の時間帯だけを、自分のスケジュールへ加えられる
      expect(others().getAllByRole('button')).toHaveLength(1);
    },
  );

  it(
    '他の人の時間帯を押すと自分の一覧に加わって選択済みになり、もう一度押すと外れる',
    { meta: { criteria: ['sessions.schedule.submit.copy-other'] } },
    async () => {
      const user = userEvent.setup();
      await open({ submissions: [[GM, '12-12T19:00', '12-12T22:00']] });
      await user.click(day(/12月12日/));
      const slot = () => others().getByRole('button', { name: '19:00〜22:00' });
      expect(slot()).toHaveAttribute('aria-pressed', 'false');

      await user.click(slot());
      expect(slot()).toHaveAttribute('aria-pressed', 'true');
      expect(mine()).toEqual(['12/12 (土) 19:00から22:00']);

      await user.click(slot());
      expect(slot()).toHaveAttribute('aria-pressed', 'false');
      expect(mine()).toEqual([]);
    },
  );

  it(
    '変更が無い間と保存を待つ間は保存を押せず、保存が終わるとその旨が出る',
    {
      meta: {
        criteria: [
          'sessions.schedule.submit.save',
          'sessions.schedule.submit.save-disabled',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const response =
        Promise.withResolvers<Awaited<ReturnType<typeof saveAction>>>();
      saveAction.mockReturnValue(response.promise);
      await open();
      expect(saveButton()).toBeDisabled();

      fill('12-12T13:00', '12-12T16:00');
      await user.click(day(/^スケジュールを追加$/));
      await waitFor(() => expect(saveButton()).toBeEnabled());
      await user.click(saveButton());

      expect(
        await actionBar().findByRole('button', { name: '保存中...' }),
      ).toBeDisabled();
      expect(saveAction).toHaveBeenCalledExactlyOnceWith(
        sessionId,
        {
          timeBlocks: [
            { startAt: toUtc('12-12T13:00'), endAt: toUtc('12-12T16:00') },
          ],
          lastSavedAt: null,
        },
        false,
      );

      response.resolve(ok([SAVED_ROW]));
      expect(
        await actionBar().findByText('スケジュールを保存しました。'),
      ).toBeVisible();
      await waitFor(() => expect(saveButton()).toBeDisabled());

      // 保存したあとに時間帯を変えると、また押せる
      await user.click(day(/^12\/12 .*を削除$/));
      expect(saveButton()).toBeEnabled();

      // 続けて保存するときは、いまの保存を最後の保存として送る
      await user.click(saveButton());
      await waitFor(() =>
        expect(saveAction).toHaveBeenLastCalledWith(
          sessionId,
          {
            timeBlocks: [],
            lastSavedAt: SAVED_ROW.updatedAt,
          },
          false,
        ),
      );
    },
  );

  it(
    '応答が途切れると裏で送り直して保存したことを伝え、それでも届かなければ、確認できなかったことを伝えて時間帯を残す',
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
      saveAction.mockRejectedValueOnce(lost).mockResolvedValue(ok([SAVED_ROW]));
      await open();
      fill('12-12T13:00', '12-12T16:00');
      await user.click(day(/^スケジュールを追加$/));
      await user.click(saveButton());
      expect(
        await actionBar().findByText('スケジュールを保存しました。'),
      ).toBeVisible();
      const [first = [], second = []]: unknown[][] = saveAction.mock.calls;
      expect(second).toEqual([...first.slice(0, -1), true]);
      expect(screen.queryByText(/ませんでした/)).toBeNull();

      await waitFor(() => expect(saveButton()).toBeDisabled());
      fill('12-13T13:00', '12-13T16:00');
      await user.click(day(/^スケジュールを追加$/));
      const added = mine();
      saveAction.mockRejectedValue(lost);
      await user.click(saveButton());
      expect(
        await actionBar().findByText(
          'サーバーに接続できず、スケジュールを保存できたか確認できませんでした',
        ),
      ).toBeVisible();
      expect(mine()).toEqual(added);
      await waitFor(() => expect(saveButton()).toBeEnabled());
    },
  );

  it(
    '時刻が足りない・前後が逆・30分単位でないときは、理由を出して時間帯を加えない',
    { meta: { criteria: ['sessions.schedule.error.submit-input'] } },
    async () => {
      const user = userEvent.setup();
      const invalid = [
        ['', '12-12T22:00', '開始・終了日時を入力してください'],
        ['12-12T19:00', '', '開始・終了日時を入力してください'],
        [
          '12-12T22:00',
          '12-12T19:00',
          '終了日時は開始日時より後にしてください',
        ],
        ['12-12T19:10', '12-12T22:00', '30分単位で指定してください'],
        ['12-12T19:00', '12-12T22:10', '30分単位で指定してください'],
      ] as const;
      for (const [start, end, message] of invalid) {
        await open();
        fill(start, end);
        await user.click(day(/^スケジュールを追加$/));

        expect((await screen.findByRole('alert')).textContent).toBe(message);
        expect(mine()).toEqual([]);
      }
    },
  );

  it(
    '自分の時間帯と重なる時間帯は、理由を出して加えない',
    { meta: { criteria: ['sessions.schedule.error.submit-input-overlap'] } },
    async () => {
      const user = userEvent.setup();
      await open({ submissions: [[PLAYER, '12-12T13:00', '12-12T16:00']] });
      const before = mine();

      for (const [start, end] of [
        ['12-12T15:30', '12-12T18:00'],
        ['12-12T13:00', '12-12T16:00'],
        ['12-12T14:00', '12-12T15:00'],
      ] as const) {
        fill(start, end);
        await user.click(day(/^スケジュールを追加$/));

        expect((await screen.findByRole('alert')).textContent).toBe(
          '既存のスケジュールと時間が重複しています',
        );
        expect(mine()).toEqual(before);
      }
    },
  );

  it(
    '保存に失敗すると理由が出て、時間帯は残り、もう一度保存できる',
    { meta: { criteria: ['sessions.schedule.error.submit-failed'] } },
    async () => {
      const user = userEvent.setup();
      saveAction
        .mockResolvedValueOnce(
          err({ message: '現在のフェーズではスケジュールを提出できません' }),
        )
        .mockResolvedValueOnce(ok([SAVED_ROW]));
      await open();
      fill('12-12T13:00', '12-12T16:00');
      await user.click(day(/^スケジュールを追加$/));
      await waitFor(() => expect(saveButton()).toBeEnabled());
      await user.click(saveButton());

      expect((await actionBar().findByRole('alert')).textContent).toBe(
        'スケジュールを保存できませんでした。現在のフェーズではスケジュールを提出できません',
      );
      expect(mine()).toEqual(['12/12 (土) 13:00から16:00']);

      await waitFor(() => expect(saveButton()).toBeEnabled());
      await user.click(saveButton());
      expect(
        await actionBar().findByText('スケジュールを保存しました。'),
      ).toBeVisible();
      expect(saveAction).toHaveBeenCalledTimes(2);
      expect(saveAction.mock.calls[1]).toEqual(saveAction.mock.calls[0]);
    },
  );

  it(
    '未保存の変更があるまま離れようとすると確認が出て、取りやめると変更ごと残る',
    { meta: { criteria: ['sessions.schedule.submit.leave-guard'] } },
    async () => {
      const user = userEvent.setup();
      const browser = stubNavigation();
      await open({ submissions: [[PLAYER, '12-13T13:00', '12-13T16:00']] });
      // 変更が無い間は止めない
      expect(closeTab()).toBe(true);
      expect(browser.navigate({ navigationType: 'traverse', delta: -2 })).toBe(
        true,
      );
      expect(canLeave(vi.fn())).toBe(true);

      fill('12-12T13:00', '12-12T16:00');
      await user.click(day(/^スケジュールを追加$/));
      await waitFor(() => expect(mine()).toHaveLength(2));
      const changed = mine();

      await expectToStayWhenCanceled(browser, [router.push, browser.go]);
      expect(mine()).toEqual(changed);
      expect(actionBar().getByRole('status')).toHaveTextContent(
        '未保存の変更があります',
      );

      // 失敗すると変更が残るので、保存の応答を待つ間も止める
      saveAction.mockReturnValue(new Promise(() => {}));
      await user.click(saveButton());
      expect(
        actionBar().getByRole('button', { name: '保存中...' }),
      ).toBeVisible();
      expect(closeTab()).toBe(false);

      await user.click(actionBar().getByRole('link', { name: 'キャンセル' }));
      await discardAndLeave();
      expect(router.push).toHaveBeenCalledExactlyOnceWith(
        `/sessions/${sessionId}`,
      );
    },
  );

  it('過ぎた時間帯は、理由を出して自分の一覧に加えない', async () => {
    const user = userEvent.setup();
    await open({ submissions: [[GM, '12-10T10:00', '12-10T15:00']] });

    // 今日を選んでいる間は、次の30分の境目から始まる
    expect(screen.getByLabelText('開始', { exact: true })).toHaveValue(
      '2026-12-10T12:00',
    );
    fill('12-10T11:30', '12-10T15:00');
    await user.click(day(/^スケジュールを追加$/));
    expect((await screen.findByRole('alert')).textContent).toBe(
      '過ぎた時間帯は追加できません',
    );

    await user.click(others().getByRole('button', { name: '10:00〜15:00' }));
    expect(others().getByRole('alert').textContent).toBe(
      '過ぎた時間帯は追加できません',
    );
    expect(mine()).toEqual([]);

    // 自分のスケジュールが変わると、前の理由は消える
    fill('12-10T12:00', '12-10T15:00');
    await user.click(day(/^スケジュールを追加$/));
    await waitFor(() => expect(mine()).toHaveLength(1));
    expect(others().queryByRole('alert')).toBeNull();
  });
});

describe('日程の再調整中の提出画面', () => {
  /** 画面の見出しの横の案内 */
  const guide = () =>
    screen.getByRole('heading', { level: 1 }).parentElement?.parentElement;
  const RESCHEDULING = '日程の再調整中';
  /** 「終了」の札が付いた、過ぎた時間帯 */
  const past = () =>
    screen
      .queryAllByText('終了', { selector: 'li *' })
      .map((badge) => badge.closest('li')?.textContent);

  it(
    'これからの時間帯を提出済みなら、見出しに再調整中の札を出し、過ぎた時間帯だけに「終了」を付ける',
    { meta: { criteria: ['sessions.schedule.reschedule.badge'] } },
    async () => {
      const submissions = [
        [PLAYER, '12-05T19:00', '12-05T22:00'],
        [PLAYER, '12-19T19:00', '12-19T22:00'],
      ] as const;
      await open({ isRescheduling: true, submissions });

      expect(guide()).toHaveTextContent(RESCHEDULING);
      expect(mine()).toHaveLength(2);
      expect(past()).toEqual([expect.stringContaining('12/5')]);
      // 過ぎた日ではなく、これからの日を選んだ状態で開く
      expect(
        screen.getByRole('region', { name: '12月19日（土）に追加' }),
      ).toBeVisible();

      await open({ submissions });
      expect(guide()).not.toHaveTextContent('再調整');
    },
  );

  it(
    '提出した時間帯がすべて過ぎていたら、どれにも「終了」を付け、今日の日付で追加の欄を開く',
    { meta: { criteria: ['sessions.schedule.reschedule.past-blocks'] } },
    async () => {
      const ended = [PLAYER, '12-09T19:00', '12-09T22:00'] as const;
      await open({ isRescheduling: true, submissions: [ended] });
      expect(guide()).toHaveTextContent(RESCHEDULING);
      expect(past()).toEqual([expect.stringContaining('12/9')]);
      expect(
        screen.getByRole('region', { name: '12月10日（木）に追加' }),
      ).toBeVisible();

      // いま続いている時間帯は、まだ過ぎていない
      await open({
        isRescheduling: true,
        submissions: [ended, [PLAYER, '12-10T11:00', '12-10T13:00']],
      });
      expect(past()).toEqual([expect.stringContaining('12/9')]);
    },
  );

  it('まだ提出していない人には、再調整中の札だけを出す', async () => {
    await open({
      isRescheduling: true,
      submissions: [[GM, '12-19T19:00', '12-19T22:00']],
    });
    expect(guide()).toHaveTextContent(RESCHEDULING);
    expect(past()).toEqual([]);
  });
});
