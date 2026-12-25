import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import {
  cancelSessionAction,
  completeSessionAction,
  updateBasicInfoAction,
  updateSessionPhaseAction,
} from '../actions';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  intro,
  openAsManager,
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
vi.mock('../../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../adapter')>()),
  getAllSystems: vi.fn(),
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
  return screen.findByRole('dialog', { name: 'セッションを完了にしますか？' });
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
        expect(cancelSessionAction).toHaveBeenCalledExactlyOnceWith(id, {
          reason,
        });
        expect(phaseBadge('中止')).toBeVisible();
      }
    },
  );

  it(
    '完了のダイアログで任意のメモを書いて確定すると、完了したことを伝えて完了に変わる',
    { meta: { criteria: ['sessions.detail.complete.done'] } },
    async () => {
      const user = userEvent.setup();
      for (const note of ['次回は導入を短くする', '']) {
        vi.mocked(completeSessionAction).mockReset();
        const detail = await openAsManager({ sessionPhase: 'IN_PROGRESS' });
        vi.mocked(completeSessionAction).mockImplementation(async () => {
          await detail.refresh({ sessionPhase: 'COMPLETED' });
          return ok(undefined);
        });
        const dialog = await openComplete(user);
        if (note !== '')
          await user.type(
            within(dialog).getByRole('textbox', { name: /GMメモ/ }),
            note,
          );
        await press(user, dialog, '完了する');

        expect(
          await screen.findByText('セッションが完了しました'),
        ).toBeVisible();
        expect(completeSessionAction).toHaveBeenCalledExactlyOnceWith(
          id,
          updatedAt,
          { note },
        );
        expect(phaseBadge('完了')).toBeInTheDocument();
      }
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
    { meta: { criteria: ['sessions.detail.error.stale-message'] } },
    async () => {
      const user = userEvent.setup();
      const message =
        'ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください';
      const stale = err({ message });
      vi.mocked(updateBasicInfoAction).mockResolvedValue(stale);
      vi.mocked(updateSessionPhaseAction).mockResolvedValue(stale);
      vi.mocked(completeSessionAction).mockResolvedValue(stale);

      await openAsManager({ sessionPhase: 'RECRUITING' });
      await user.click(screen.getByRole('button', { name: '基本情報を編集' }));
      const info = region('基本情報');
      await user.click(info.getByRole('button', { name: '保存' }));
      expect(await info.findByRole('alert')).toHaveTextContent(message);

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
