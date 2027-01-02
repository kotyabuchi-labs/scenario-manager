import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import {
  cancelSessionAction,
  completeSessionAction,
  updateSessionPhaseAction,
} from '../actions';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createDetail,
  gm,
  holdResponse,
  intro,
  MANAGERS,
  openAsManager,
  openSessionDetail,
  player,
  region,
} from '@/__tests__/helpers/sessionDetail';
import { err, ok } from '@/types/result';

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

const { gameSessionId: id, updatedAt } = mockSession;
const TEXT_TO_CONFIRM = /「取り消す」と入力/;

const openCloseRecruiting = async (user: User) => {
  await user.click(screen.getByRole('button', { name: '募集を締め切る' }));
  return screen.findByRole('alertdialog', { name: '募集を締め切りますか？' });
};
const openReopen = async (user: User) => {
  await user.click(screen.getByRole('button', { name: 'セッションの操作' }));
  await user.click(
    await screen.findByRole('menuitem', { name: '募集を再開する' }),
  );
  return screen.findByRole('alertdialog', { name: '募集を再開しますか？' });
};
const openCancel = async (user: User) => {
  await user.click(screen.getByRole('button', { name: 'セッションの操作' }));
  await user.click(
    await screen.findByRole('menuitem', { name: 'セッションを取り消す' }),
  );
  return screen.findByRole('alertdialog', {
    name: 'セッションを取り消しますか？',
  });
};
const openComplete = async (user: User) => {
  await user.click(
    screen.getByRole('button', { name: 'セッションを完了にする' }),
  );
  return screen.findByRole('dialog', { name: 'セッションを完了にする' });
};
const press = (user: User, dialog: HTMLElement, name: string) =>
  user.click(within(dialog).getByRole('button', { name }));

/** 見出しの領域のフェーズのバッジ */
const phaseBadge = (label: string) =>
  intro().queryByText(label, { exact: true });

beforeEach(() => {
  mockVisibleClientRects();
  return () => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  };
});

describe('セッションの進行の操作', () => {
  it(
    '募集の締め切りを確認で確定すると、準備中に変わって知らせが出る',
    { meta: { criteria: ['sessions.detail.phase.close-recruiting'] } },
    async () => {
      const user = userEvent.setup();
      const detail = await openAsManager({ sessionPhase: 'RECRUITING' });
      vi.mocked(updateSessionPhaseAction).mockImplementation(
        async (_id, sessionPhase) => {
          await detail.refresh({ sessionPhase });
          return ok(undefined);
        },
      );
      expect(phaseBadge('募集中')).toBeVisible();
      const dialog = await openCloseRecruiting(user);
      expect(updateSessionPhaseAction).not.toHaveBeenCalled();
      await press(user, dialog, '締め切る');

      expect(
        await screen.findByText(
          '募集を締め切りました。準備フェーズに移行しました',
        ),
      ).toBeVisible();
      expect(updateSessionPhaseAction).toHaveBeenCalledExactlyOnceWith(
        id,
        'PREPARATION',
        updatedAt,
        false,
      );
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(phaseBadge('準備中')).toBeVisible();
      expect(
        region('進行状況').queryByRole('button', { name: '募集を締め切る' }),
      ).toBeNull();
    },
  );

  it(
    '取り消しは「取り消す」と入力するまで実行できず、実行すると理由を送って中止に変わる',
    {
      meta: {
        criteria: [
          'sessions.detail.cancel.confirm-text',
          'sessions.detail.cancel.done',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      for (const { reason } of [{ reason: '急用のため' }, { reason: '' }]) {
        vi.mocked(cancelSessionAction).mockReset();
        const detail = await openAsManager({ sessionPhase: 'PREPARATION' });
        vi.mocked(cancelSessionAction).mockImplementation(async () => {
          await detail.refresh({ sessionPhase: 'CANCELLED' });
          return ok(undefined);
        });
        const dialog = await openCancel(user);
        const confirm = within(dialog).getByRole('button', {
          name: 'セッションを取り消す',
        });
        const typed = within(dialog).getByRole('textbox', {
          name: TEXT_TO_CONFIRM,
        });
        for (const text of ['', '取り消', '取り消しす']) {
          await user.clear(typed);
          if (text !== '') await user.type(typed, text);
          expect(confirm).toHaveAttribute('aria-disabled', 'true');
          await user.click(confirm);
        }
        expect(cancelSessionAction).not.toHaveBeenCalled();

        await user.clear(typed);
        await user.type(typed, '取り消す');
        if (reason !== '')
          await user.type(
            within(dialog).getByRole('textbox', { name: /取り消し理由/ }),
            reason,
          );
        await user.click(confirm);

        await waitFor(() => expect(dialog).not.toBeInTheDocument());
        expect(cancelSessionAction).toHaveBeenCalledExactlyOnceWith(
          id,
          {
            reason,
          },
          false,
        );
        expect(phaseBadge('中止')).toBeVisible();
      }
    },
  );

  it(
    '完了のダイアログで「完了する」を押すと、完了したことを伝えて完了に変わる',
    {
      meta: {
        criteria: [
          'sessions.detail.complete.confirmed',
          'sessions.detail.complete.review-link',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const reviewHref = `/sessions/history/${id}#session-review`;
      for (const { recap, scenario, reviewLinks } of [
        {
          recap: { result: '全員生還', body: '次回は導入を短くする' },
          scenario: mockSession.scenario,
          reviewLinks: [reviewHref],
        },
        // シナリオが決まっていなければ、レビューへの入口は出ない
        {
          recap: { result: '', body: '' },
          scenario: null,
          reviewLinks: [],
        },
      ]) {
        vi.mocked(completeSessionAction).mockReset();
        const detail = await openAsManager({
          sessionPhase: 'IN_PROGRESS',
          scenario,
        });
        vi.mocked(completeSessionAction).mockImplementation(async () => {
          await detail.refresh({ sessionPhase: 'COMPLETED' });
          return ok(undefined);
        });
        const dialog = await openComplete(user);
        for (const [name, text] of [
          ['結果', recap.result],
          ['振り返り', recap.body],
        ] as const)
          if (text !== '')
            await user.type(
              within(dialog).getByRole('textbox', { name }),
              text,
            );
        await press(user, dialog, '完了する');

        expect(
          await screen.findByText('セッションが完了しました'),
        ).toBeVisible();
        const result = within(screen.getByRole('dialog', { name: '完了' }));
        expect(
          result
            .queryAllByRole('link', { name: 'レビューを書く' })
            .map((link) => link.getAttribute('href')),
        ).toEqual(reviewLinks);
        expect(
          result.queryAllByRole('button', { name: 'あとで' }),
        ).toHaveLength(reviewLinks.length);
        expect(completeSessionAction).toHaveBeenCalledExactlyOnceWith(
          id,
          updatedAt,
          recap,
          false,
        );
        expect(phaseBadge('完了')).toBeInTheDocument();
      }
    },
  );

  it('完了のダイアログの開催日は、DB の日時を日本時間の日付で出す', async () => {
    await openAsManager({
      sessionPhase: 'IN_PROGRESS',
      scheduleDate: '2026-03-14T16:00:00+00:00',
    });
    const dialog = await openComplete(userEvent.setup());

    expect(within(dialog).getByText('2026年3月15日')).toBeVisible();
  });
});

describe('募集の再開', () => {
  it(
    '主催者のメニューに「募集を再開する」が出るのは準備中だけ',
    { meta: { criteria: ['sessions.detail.phase.reopen-entry'] } },
    async () => {
      const user = userEvent.setup();
      for (const { sessionPhase, count } of [
        { sessionPhase: 'RECRUITING', count: 0 },
        { sessionPhase: 'PREPARATION', count: 1 },
        { sessionPhase: 'IN_PROGRESS', count: 0 },
      ] as const) {
        for (const viewerId of MANAGERS) {
          await openSessionDetail({
            viewerId,
            session: createDetail({ sessionPhase }),
          });
          await user.click(
            screen.getByRole('button', { name: 'セッションの操作' }),
          );
          expect(
            await screen.findByRole('menuitem', {
              name: 'セッションを取り消す',
            }),
          ).toBeVisible();
          expect(
            screen.queryAllByRole('menuitem', { name: '募集を再開する' }),
          ).toHaveLength(count);
        }
      }
    },
  );

  it(
    '確認で「再開する」を押すと、応答を待つ間は送り直せず、募集中に変わって知らせが出る',
    {
      meta: {
        criteria: ['sessions.detail.phase.reopen-recruiting'],
        commonEvidence: ['session-reopen-pending'],
      },
    },
    async () => {
      const user = userEvent.setup();
      const detail = await openAsManager({ sessionPhase: 'PREPARATION' });
      const { respond } = holdResponse(vi.mocked(updateSessionPhaseAction));
      const dialog = await openReopen(user);
      expect(updateSessionPhaseAction).not.toHaveBeenCalled();
      await press(user, dialog, '再開する');
      await user.click(within(dialog).getByRole('button', { name: /再開/ }));
      await user.keyboard('{Escape}');
      expect(dialog).toHaveAttribute('data-state', 'open');
      expect(updateSessionPhaseAction).toHaveBeenCalledExactlyOnceWith(
        id,
        'RECRUITING',
        updatedAt,
        false,
      );

      await detail.refresh({ sessionPhase: 'RECRUITING' });
      await respond(ok(undefined));

      expect(await screen.findByText('募集を再開しました')).toBeVisible();
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(phaseBadge('募集中')).toBeVisible();
    },
  );

  it(
    'プレイヤーの席が埋まっているときだけ、確認に満席の人数を出し、参加上限を変える欄へ移れる',
    { meta: { criteria: ['sessions.detail.phase.reopen-full'] } },
    async () => {
      const user = userEvent.setup();
      const participants = [gm, player];
      for (const { maxParticipantCount, remainingSeatCount, isFull } of [
        { maxParticipantCount: 1, remainingSeatCount: 0, isFull: true },
        // GM は席を使わないので、確定した人数が上限と同じでも1席空いている
        { maxParticipantCount: 2, remainingSeatCount: 1, isFull: false },
        // 0 は上限なし
        { maxParticipantCount: 0, remainingSeatCount: 0, isFull: false },
      ]) {
        await openAsManager({
          sessionPhase: 'PREPARATION',
          participants,
          maxParticipantCount,
          remainingSeatCount,
        });
        const dialog = await openReopen(user);
        if (!isFull) {
          expect(dialog).not.toHaveTextContent('満席');
          continue;
        }
        expect(within(dialog).getByText('満席 1 / 1')).toBeVisible();
        await user.click(
          within(dialog).getByRole('button', { name: '参加上限を変更' }),
        );
        await waitFor(() =>
          expect(screen.queryByRole('alertdialog')).toBeNull(),
        );
        const capacity = await region('基本情報').findByRole('spinbutton', {
          name: '参加上限の人数',
        });
        await waitFor(() => expect(capacity).toHaveFocus());
        expect(updateSessionPhaseAction).not.toHaveBeenCalled();
      }
    },
  );

  it(
    '再開に失敗すると、確認は開いたままエラーを表示し、フェーズは準備中のまま',
    {
      meta: {
        criteria: ['sessions.detail.error.reopen-dialog'],
        commonEvidence: ['session-reopen-failure'],
      },
    },
    async () => {
      const user = userEvent.setup();
      const message = 'セッションの状態を変更できませんでした';
      vi.mocked(updateSessionPhaseAction).mockResolvedValue(err({ message }));
      await openAsManager({ sessionPhase: 'PREPARATION' });
      const dialog = await openReopen(user);
      await press(user, dialog, '再開する');
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        message,
      );
      expect(dialog).toHaveAttribute('data-state', 'open');
      expect(phaseBadge('準備中')).toBeInTheDocument();
      expect(screen.queryByText('募集を再開しました')).toBeNull();
    },
  );

  it(
    '応答を受け取れないと、確認を開いたまま、結果が分からないことを伝える',
    { meta: { commonEvidence: ['session-reopen-unknown'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(updateSessionPhaseAction).mockRejectedValue(
        new TypeError('Failed to fetch'),
      );
      await openAsManager({ sessionPhase: 'PREPARATION' });
      const dialog = await openReopen(user);
      await press(user, dialog, '再開する');
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'サーバーに接続できず、募集を再開できたか確認できませんでした',
      );
      expect(document.body).not.toHaveTextContent('Failed to fetch');
    },
  );

  it(
    '応答が途切れても、送り直しで成功の応答が届けば、再開したことを伝える',
    { meta: { criteria: ['sessions.detail.error.answer-lost'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(updateSessionPhaseAction)
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(ok(undefined));
      await openAsManager({ sessionPhase: 'PREPARATION' });
      const dialog = await openReopen(user);
      await press(user, dialog, '再開する');
      expect(await screen.findByText('募集を再開しました')).toBeVisible();
      expect(
        vi
          .mocked(updateSessionPhaseAction)
          .mock.calls.map(([, , , isResend]) => isResend),
      ).toEqual([false, true]);
    },
  );
});

describe('完了のダイアログ', () => {
  it(
    '完了しても行わない処理を表示しない',
    { meta: { criteria: ['sessions.detail.complete.no-unimplemented-steps'] } },
    async () => {
      const user = userEvent.setup();
      await openAsManager({ sessionPhase: 'IN_PROGRESS' });
      const dialog = await openComplete(user);
      expect(within(dialog).queryByRole('list')).toBeNull();
      expect(dialog).not.toHaveTextContent(
        /完了時の処理|ステータス|経験点|アーカイブ/,
      );
    },
  );
});

describe('セッションの進行の操作の失敗', () => {
  it(
    '締め切り・取り消し・完了が失敗すると、ダイアログは開いたままエラーを表示する',
    { meta: { criteria: ['sessions.detail.error.dialogs'] } },
    async () => {
      const user = userEvent.setup();
      const message = '処理に失敗しました';
      const failed = err({ message });
      vi.mocked(updateSessionPhaseAction).mockResolvedValue(failed);
      vi.mocked(cancelSessionAction).mockResolvedValue(failed);
      vi.mocked(completeSessionAction).mockResolvedValue(failed);

      const expectError = async (dialog: HTMLElement) => {
        expect(await within(dialog).findByRole('alert')).toHaveTextContent(
          message,
        );
        // 閉じる途中も DOM には残るので、開いた状態かで見る
        expect(dialog).toHaveAttribute('data-state', 'open');
      };

      await openAsManager({ sessionPhase: 'RECRUITING' });
      const closing = await openCloseRecruiting(user);
      await press(user, closing, '締め切る');
      await expectError(closing);

      await openAsManager({ sessionPhase: 'PREPARATION' });
      const cancelling = await openCancel(user);
      await user.type(
        within(cancelling).getByRole('textbox', { name: TEXT_TO_CONFIRM }),
        '取り消す',
      );
      await press(user, cancelling, 'セッションを取り消す');
      await expectError(cancelling);

      await openAsManager({ sessionPhase: 'IN_PROGRESS' });
      const completing = await openComplete(user);
      await press(user, completing, '完了する');
      await expectError(completing);
      expect(screen.queryByText('セッションが完了しました')).toBeNull();
    },
  );

  it(
    'ほかで更新されていて受け付けられなかったときは、読み込み直しを促す文を表示する',
    { meta: { criteria: ['sessions.detail.error.phase-conflict'] } },
    async () => {
      const user = userEvent.setup();
      const message =
        'ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください';
      const stale = err({ message });
      vi.mocked(updateSessionPhaseAction).mockResolvedValue(stale);
      vi.mocked(completeSessionAction).mockResolvedValue(stale);

      await openAsManager({ sessionPhase: 'RECRUITING' });
      const closing = await openCloseRecruiting(user);
      await press(user, closing, '締め切る');
      expect(await within(closing).findByRole('alert')).toHaveTextContent(
        message,
      );

      await openAsManager({ sessionPhase: 'IN_PROGRESS' });
      const completing = await openComplete(user);
      await press(user, completing, '完了する');
      expect(await within(completing).findByRole('alert')).toHaveTextContent(
        message,
      );
    },
  );

  it(
    '今のフェーズでは許されない変更が受け付けられなかったときは、その文を表示する',
    { meta: { criteria: ['sessions.detail.error.transition-message'] } },
    async () => {
      const user = userEvent.setup();
      const message = '今の状態ではこの操作はできません';
      vi.mocked(updateSessionPhaseAction).mockResolvedValue(err({ message }));
      await openAsManager({ sessionPhase: 'RECRUITING' });
      const closing = await openCloseRecruiting(user);
      await press(user, closing, '締め切る');
      expect(await within(closing).findByRole('alert')).toHaveTextContent(
        message,
      );
    },
  );
});
