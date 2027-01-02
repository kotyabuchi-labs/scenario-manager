import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getDefaultStore } from 'jotai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockPushClient } from '../../../../../../.storybook/mocks/pushClient';
import { loadWithdrawalSessions, withdraw } from '../../withdrawalActions';
import { WithdrawalDialog } from './WithdrawalDialog';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { systemMessagesAtom } from '@/store/systemMessage';
import { err, ok } from '@/types/result';

import type { WithdrawalSession } from '../../interface';

vi.mock('../../withdrawalActions', () => ({
  loadWithdrawalSessions: vi.fn(),
  withdraw: vi.fn(),
}));
vi.mock('@/lib/resendTiming', () => ({
  RESEND_DELAYS_MS: [1, 1],
  RESEND_LIMIT_MS: 10_000,
}));

const ids = {
  early: '01KC0000000000000000000001',
  late: '01KC0000000000000000000002',
  added: '01KC0000000000000000000003',
};

const session = (
  overrides: Partial<WithdrawalSession> = {},
): WithdrawalSession => ({
  sessionId: ids.early,
  sessionName: '早い卓',
  date: '2026-12-05',
  willCancel: false,
  roles: ['PLAYER'],
  isPending: false,
  confirmedCount: 0,
  pendingCount: 0,
  ...overrides,
});

const cancelledSessions = [
  session({
    willCancel: true,
    roles: ['host', 'KEEPER'],
    pendingCount: 2,
  }),
  session({
    sessionId: ids.late,
    sessionName: '未定の卓',
    date: null,
    willCancel: true,
    roles: ['host'],
    confirmedCount: 1,
    pendingCount: 2,
  }),
];

const opener = () => screen.getByRole('button', { name: '退会する' });
const field = () =>
  screen.getByRole('textbox', {
    name: '確認のため「退会する」と入力してください',
  });
const dialog = () =>
  screen.getByRole('alertdialog', { name: '退会しますか？' });
const submitButton = () =>
  within(dialog()).getByRole('button', { name: /退会する/ });
const rows = (region: string) =>
  within(screen.getByRole('region', { name: region }))
    .getAllByRole('listitem')
    .map((row) => row.textContent);

/** 「退会する」を押して、確認が出るまで待つ。 */
const openDialog = async (sessions: WithdrawalSession[] = []) => {
  vi.mocked(loadWithdrawalSessions).mockResolvedValue(ok(sessions));
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  render(<WithdrawalDialog />);
  await user.click(opener());
  await screen.findByRole('alertdialog');
  return user;
};

describe('退会の確認', () => {
  let client: ReturnType<typeof mockPushClient>;

  beforeEach(() => {
    mockVisibleClientRects();
    vi.mocked(loadWithdrawalSessions).mockReset();
    vi.mocked(withdraw).mockReset();
    client = mockPushClient({ permission: 'granted', isSubscribed: true });
  });

  afterEach(() => {
    client.restore();
    vi.restoreAllMocks();
  });

  it(
    '取り消せないこと、消えるもの、名前を外して残るものを出す',
    { meta: { criteria: ['settings.withdrawal.confirm.contents'] } },
    async () => {
      await openDialog();

      const effects = within(dialog()).getByRole('note');
      expect(effects).toHaveTextContent('この操作は取り消せません。');
      const [removed, kept] = within(effects).getAllByRole('term');
      expect(removed).toHaveTextContent('消える');
      expect(kept).toHaveTextContent('「退会した利用者」として残る');
      const [removedItems, keptItems] =
        within(effects).getAllByRole('definition');
      expect(removedItems).toHaveTextContent(
        'プロフィール・フォロー・お気に入り・プレイ済み・フィードバックへの投票・キャラシのURL・通知・チャンネル構成のテンプレート',
      );
      expect(keptItems).toHaveTextContent(
        'レビュー・フィードバック・登録したシナリオ・プレイ動画・終わったセッション',
      );
      expect(screen.queryByRole('region')).toBeNull();
    },
  );

  it(
    '中止になるセッションを、件数と、人数を添えた一覧で警告する',
    { meta: { criteria: ['settings.withdrawal.confirm.cancelled'] } },
    async () => {
      await openDialog([
        ...cancelledSessions,
        session({ sessionId: ids.added, sessionName: '参加だけの卓' }),
      ]);

      expect(screen.getByText('中止 2件')).toBeVisible();
      const [early, undecided, ...rest] = rows(
        '2件のセッションが中止になります',
      );
      expect(early).toContain('12月5日（土）');
      expect(early).toContain('早い卓主催GM申請中 2人');
      expect(undecided).toContain('未定');
      expect(undecided).toContain('未定の卓主催参加者 1人 ・ 申請中 2人');
      expect(rest).toEqual([]);
      expect(screen.getByText('参加者と申請中の人に通知')).toBeVisible();
      expect(
        screen.getByText('ほかの人をGMにすると続けられます。'),
      ).toBeVisible();
    },
  );

  it(
    '中止になるセッションに本人しかいなければ、通知と引き継ぎの案内を出さない',
    { meta: { criteria: ['settings.withdrawal.confirm.cancelled'] } },
    async () => {
      await openDialog([session({ willCancel: true, roles: ['host'] })]);

      expect(rows('1件のセッションが中止になります')).toHaveLength(1);
      expect(screen.queryByText('参加者と申請中の人に通知')).toBeNull();
      expect(
        screen.queryByText('ほかの人をGMにすると続けられます。'),
      ).toBeNull();
    },
  );

  it('入力欄の説明として、中止の件数と取り消せないことを読み上げる', async () => {
    await openDialog(cancelledSessions);

    expect(field()).toHaveAccessibleDescription(
      '2件のセッションが中止になります この操作は取り消せません。',
    );
  });

  it('送ったあとの読み直しに失敗したら、「閉じる」へフォーカスを移す', async () => {
    vi.mocked(withdraw).mockResolvedValue(
      err({
        message: '中止になるセッションが増えました',
        isSessionsChanged: true,
      }),
    );
    const user = await openDialog();
    vi.mocked(loadWithdrawalSessions).mockResolvedValue(
      err({ message: 'セッションを読み込めませんでした' }),
    );
    await user.type(field(), '退会する{Enter}');

    await screen.findByRole('dialog', { name: '退会' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '閉じる' })).toHaveFocus(),
    );
  });

  it(
    '続くセッションを「外れるセッション」に並べ、中止とは言わない',
    { meta: { criteria: ['settings.withdrawal.confirm.leaving'] } },
    async () => {
      await openDialog([
        session({ roles: ['KEEPER'], confirmedCount: 3 }),
        session({
          sessionId: ids.late,
          sessionName: '申請した卓',
          date: null,
          roles: [],
          isPending: true,
        }),
      ]);

      const [early, pending, ...rest] = rows('外れるセッション');
      expect(early).toContain('12月5日（土）');
      expect(early).toMatch(/早い卓GM$/);
      expect(pending).toMatch(/申請した卓申請中$/);
      expect(rest).toEqual([]);
      expect(screen.queryByText(/中止/)).toBeNull();
    },
  );

  it(
    '「退会する」と入力するまで押せない',
    { meta: { criteria: ['settings.withdrawal.confirm.typed'] } },
    async () => {
      vi.mocked(withdraw).mockResolvedValue(ok(undefined));
      const user = await openDialog();

      expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
      await user.click(submitButton());
      await user.type(field(), '退会{Enter}');
      expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
      expect(withdraw).not.toHaveBeenCalled();

      await user.type(field(), 'する');
      expect(submitButton()).not.toHaveAttribute('aria-disabled', 'true');
      await user.click(submitButton());
      expect(withdraw).toHaveBeenCalledOnce();
    },
  );

  it(
    '中止になるセッションがあっても、見せたものを添えて退会できる',
    { meta: { criteria: ['settings.withdrawal.confirm.not-blocked'] } },
    async () => {
      vi.mocked(withdraw).mockResolvedValue(ok(undefined));
      const user = await openDialog([
        ...cancelledSessions,
        session({ sessionId: ids.added }),
      ]);

      await user.type(field(), '退会する{Enter}');

      expect(withdraw).toHaveBeenCalledExactlyOnceWith({
        withdrawalId: expect.stringMatching(/^[0-9A-Z]{26}$/),
        confirmedCancelIds: [ids.early, ids.late],
      });
      await waitFor(() =>
        expect(
          getDefaultStore()
            .get(systemMessagesAtom)
            .map(({ level, message }) => [level, message]),
        ).toContainEqual(['success', '退会しました']),
      );
      expect(client.isSubscribed()).toBe(false);
    },
  );

  it(
    '開くと入力欄にフォーカスが移り、閉じると「退会する」に戻る',
    { meta: { criteria: ['settings.withdrawal.a11y.initial-focus'] } },
    async () => {
      const user = await openDialog();
      await waitFor(() => expect(field()).toHaveFocus());

      await user.click(screen.getByRole('button', { name: 'キャンセル' }));

      await waitFor(() => expect(opener()).toHaveFocus());
      expect(screen.queryByRole('alertdialog')).toBeNull();
    },
  );

  it(
    'セッションを読み込めないと、退会の操作を出さずに知らせ、再試行できる',
    {
      meta: {
        criteria: ['settings.withdrawal.error.load'],
        commonEvidence: ['withdrawal-load-failure', 'withdrawal-load-retry'],
      },
    },
    async () => {
      vi.mocked(loadWithdrawalSessions).mockRejectedValueOnce(
        new Error('Failed to fetch'),
      );
      const user = userEvent.setup({ pointerEventsCheck: 0 });
      render(<WithdrawalDialog />);
      await user.click(opener());

      const failed = await screen.findByRole('dialog', { name: '退会' });
      await waitFor(() =>
        expect(within(failed).getByRole('alert')).toHaveTextContent(
          'セッションを読み込めませんでした',
        ),
      );
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(
        within(failed).queryByRole('button', { name: '退会する' }),
      ).toBeNull();

      vi.mocked(loadWithdrawalSessions).mockResolvedValue(ok([]));
      await user.click(within(failed).getByRole('button', { name: '再試行' }));
      await waitFor(() => expect(field()).toHaveFocus());
      expect(dialog()).toBeVisible();
    },
  );

  it(
    '開き直したときに読み込めないと、前の一覧を出さずに知らせ、再試行できる',
    { meta: { commonEvidence: ['withdrawal-reload-failure'] } },
    async () => {
      const user = await openDialog(cancelledSessions);
      await user.click(screen.getByRole('button', { name: 'キャンセル' }));
      await waitFor(() => expect(opener()).toHaveFocus());

      vi.mocked(loadWithdrawalSessions).mockResolvedValueOnce(
        err({ message: 'セッションを読み込めませんでした' }),
      );
      await user.click(opener());
      const failed = await screen.findByRole('dialog', { name: '退会' });
      await waitFor(() =>
        expect(within(failed).getByRole('alert')).toHaveTextContent(
          /^セッションを読み込めませんでした$/,
        ),
      );
      expect(screen.queryByRole('region')).toBeNull();

      await user.click(within(failed).getByRole('button', { name: '再試行' }));
      expect(
        await screen.findByRole('region', {
          name: '2件のセッションが中止になります',
        }),
      ).toBeVisible();
    },
  );

  it(
    '失敗すると、入力を保ったまま知らせ、もう一度押せる',
    {
      meta: {
        criteria: ['settings.withdrawal.error.failed'],
        commonEvidence: ['withdrawal-failure'],
      },
    },
    async () => {
      vi.mocked(withdraw).mockResolvedValue(
        err({ message: '退会できませんでした' }),
      );
      const user = await openDialog();
      await user.type(field(), '退会する{Enter}');

      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent(
          '退会できませんでした',
        ),
      );
      expect(field()).toHaveValue('退会する');

      await user.click(submitButton());
      expect(withdraw).toHaveBeenCalledTimes(2);
      const [first, second] = vi.mocked(withdraw).mock.calls;
      expect(second).toEqual(first);
    },
  );

  it(
    '中止になるセッションが増えていたら、一覧を新しくし、入力を空に戻して知らせる',
    { meta: { criteria: ['settings.withdrawal.error.cancelled-changed'] } },
    async () => {
      vi.mocked(withdraw).mockResolvedValue(
        err({
          message: '中止になるセッションが増えました',
          isSessionsChanged: true,
        }),
      );
      const user = await openDialog([cancelledSessions[0] ?? session()]);
      vi.mocked(loadWithdrawalSessions).mockResolvedValue(
        ok(cancelledSessions),
      );
      await user.type(field(), '退会する{Enter}');

      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent(
          '中止になるセッションが増えました',
        ),
      );
      expect(rows('2件のセッションが中止になります')).toHaveLength(2);
      expect(field()).toHaveValue('');
      expect(submitButton()).toHaveAttribute('aria-disabled', 'true');

      await user.type(field(), '退会する{Enter}');
      expect(withdraw).toHaveBeenLastCalledWith(
        expect.objectContaining({ confirmedCancelIds: [ids.early, ids.late] }),
      );
    },
  );

  it(
    '応答を待つあいだは、閉じることも、もう一度押すこともできない',
    {
      meta: {
        criteria: ['settings.withdrawal.error.double-submit'],
        commonEvidence: ['withdrawal-pending'],
      },
    },
    async () => {
      const answer =
        Promise.withResolvers<Awaited<ReturnType<typeof withdraw>>>();
      vi.mocked(withdraw).mockReturnValue(answer.promise);
      const user = await openDialog(cancelledSessions);
      const isListInert = () =>
        within(dialog()).getByRole('list').closest('[inert]') !== null;
      expect(isListInert()).toBe(false);
      await user.type(field(), '退会する{Enter}');
      // 一覧のリンクから離れると、退会の結果を受け取れない
      await waitFor(() => expect(isListInert()).toBe(true));

      await user.click(submitButton());
      await user.type(field(), '{Enter}');
      await user.click(screen.getByRole('button', { name: 'キャンセル' }));
      await user.keyboard('{Escape}');

      expect(withdraw).toHaveBeenCalledOnce();
      // 閉じるときは、閉じる動きを始めてから消える
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(dialog()).toHaveAttribute('data-state', 'open');
      await act(async () =>
        answer.resolve(err({ message: '退会できませんでした' })),
      );
    },
  );

  it(
    '応答が届かないと、同じ番号で裏で確かめ直し、済んでいれば退会したと知らせる',
    { meta: { criteria: ['settings.withdrawal.error.answer-lost'] } },
    async () => {
      const store = getDefaultStore();
      const countNotices = () =>
        store
          .get(systemMessagesAtom)
          .filter(({ message }) => message === '退会しました').length;
      const before = countNotices();
      const answer =
        Promise.withResolvers<Awaited<ReturnType<typeof withdraw>>>();
      vi.mocked(withdraw)
        .mockRejectedValueOnce(new Error('Failed to fetch'))
        .mockReturnValue(answer.promise);
      const user = await openDialog();
      await user.type(field(), '退会する{Enter}');

      // 確かめ直している間も、送信中のまま閉じられない
      await waitFor(() => expect(withdraw).toHaveBeenCalledTimes(2));
      expect(screen.getByRole('button', { name: 'キャンセル' })).toBeDisabled();
      await user.keyboard('{Escape}');
      expect(dialog()).toHaveAttribute('data-state', 'open');

      await act(async () => answer.resolve(ok(undefined)));
      await waitFor(() => expect(countNotices()).toBe(before + 1));
      const [first, second] = vi.mocked(withdraw).mock.calls;
      expect(second).toEqual(first);
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it(
    '確かめ直しても応答が無ければ、確認を開いたまま、分からないことを知らせる',
    {
      meta: {
        criteria: ['settings.withdrawal.error.no-answer'],
        commonEvidence: ['withdrawal-no-answer'],
      },
    },
    async () => {
      vi.mocked(withdraw).mockRejectedValue(new Error('Failed to fetch'));
      const user = await openDialog();
      await user.type(field(), '退会する{Enter}');

      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent(
          'サーバーに接続できず、退会できたか確認できませんでした',
        ),
      );
      expect(field()).toHaveValue('退会する');
    },
  );
});
