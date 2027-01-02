import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerDiscordDm } from './actions';
import { DiscordDmPrompt } from './DiscordDmPrompt';

import { waitForDiscordDmQuestionFocus } from '@/__tests__/helpers/discordDmQuestion';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { err, ok } from '@/types/result';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('./actions', () => ({ answerDiscordDm: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

type AnswerResult = Awaited<ReturnType<typeof answerDiscordDm>>;

const ANSWERS = [
  { name: '受け取る', other: '受け取らない', enabled: true },
  { name: '受け取らない', other: '受け取る', enabled: false },
] as const;

const answerButton = (name: string) => screen.getByRole('button', { name });
const queryDialog = () =>
  screen.queryByRole('dialog', { name: 'Discordの通知' });
const expectClosed = () => waitFor(() => expect(queryDialog()).toBeNull());

const setup = async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  const view = render(<DiscordDmPrompt userId="user-1" needsAnswer />);
  await waitForDiscordDmQuestionFocus();
  return { user, ...view };
};

/** もう答えられないと分かったあとの、閉じる操作。 */
const DISMISSALS = [
  (user: ReturnType<typeof userEvent.setup>) =>
    user.click(answerButton('閉じる')),
  (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}'),
];

/** 閉じる操作（Escape とダイアログの外側のクリック）を試す。 */
const tryToDismiss = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.keyboard('{Escape}');
  const backdrop = document.querySelector(
    '[data-scope="dialog"][data-part="backdrop"]',
  );
  if (isNil(backdrop)) throw new Error('ダイアログの幕が見つかりません');
  await user.pointer({ keys: '[MouseLeft]', target: backdrop });
};

describe('DiscordDmPrompt', () => {
  beforeEach(() => {
    mockVisibleClientRects();
    vi.mocked(answerDiscordDm).mockReset();
    vi.mocked(answerDiscordDm).mockResolvedValue(ok(undefined));
    refresh.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('答えが要らなければ、何も出さない', () => {
    render(<DiscordDmPrompt userId="user-1" needsAnswer={false} />);

    expect(queryDialog()).toBeNull();
  });

  it(
    '閉じるボタンがなく、回答が保存されるまで Escape や外側のクリックでも閉じない',
    { meta: { criteria: ['auth.dm.existing-cannot-dismiss'] } },
    async () => {
      const submission = Promise.withResolvers<AnswerResult>();
      vi.mocked(answerDiscordDm).mockReturnValueOnce(submission.promise);
      const { user } = await setup();
      const expectToStayOpen = async () => {
        await tryToDismiss(user);
        expect(queryDialog()).toBeVisible();
        expect(screen.queryByRole('button', { name: '閉じる' })).toBeNull();
      };

      // まだ答えていない・保存の応答を待っている・保存に失敗した
      await expectToStayOpen();
      expect(answerDiscordDm).not.toHaveBeenCalled();
      await user.click(answerButton('受け取る'));
      await expectToStayOpen();
      submission.resolve(err({ reason: 'failed', message: '保存の失敗' }));
      await screen.findByRole('alert');
      await expectToStayOpen();

      await user.click(answerButton('受け取る'));
      await expectClosed();
    },
  );

  it(
    '「受け取る」「受け取らない」のどちらを選んでも、保存できると閉じる',
    { meta: { criteria: ['auth.dm.existing-close'] } },
    async () => {
      for (const { name, enabled } of ANSWERS) {
        const { user, unmount } = await setup();

        await user.click(answerButton(name));

        await expectClosed();
        expect(answerDiscordDm).toHaveBeenLastCalledWith(
          {
            viewerId: 'user-1',
            enabled,
          },
          false,
        );
        unmount();
      }
    },
  );

  it('保存のあとに画面が取り直されても、もう一度開かない', async () => {
    const { user, rerender } = await setup();
    await user.click(answerButton('受け取る'));
    await expectClosed();

    rerender(<DiscordDmPrompt userId="user-1" needsAnswer={false} />);
    rerender(<DiscordDmPrompt userId="user-1" needsAnswer />);

    expect(queryDialog()).toBeNull();
  });

  it(
    'どちらのボタンを押したあとも、応答が返るまでは、どちらを押しても再送信しない',
    { meta: { criteria: ['auth.dm.pending'] } },
    async () => {
      for (const { name, other } of ANSWERS) {
        vi.mocked(answerDiscordDm).mockClear();
        const submission = Promise.withResolvers<AnswerResult>();
        vi.mocked(answerDiscordDm).mockReturnValueOnce(submission.promise);
        const { user, unmount } = await setup();
        const pressed = answerButton(name);

        await user.click(pressed);
        expect(await screen.findByRole('button', { name: /保存中/ })).toBe(
          pressed,
        );
        expect(pressed).toHaveFocus();
        await user.click(pressed);
        await user.click(answerButton(other));
        await user.keyboard('{Enter}');
        fireEvent.click(answerButton(other));

        expect(answerDiscordDm).toHaveBeenCalledTimes(1);
        submission.resolve(ok(undefined));
        await expectClosed();
        unmount();
      }
    },
  );

  it(
    'DBの失敗でも通信の失敗でも、確認に留まって失敗を知らせ、もう一度答えられる',
    {
      meta: {
        criteria: ['auth.dm.existing-save-failure', 'auth.dm.no-answer'],
      },
    },
    async () => {
      const { user } = await setup();

      vi.mocked(answerDiscordDm).mockResolvedValueOnce(
        err({ reason: 'failed', message: '回答を保存できませんでした' }),
      );
      await user.click(answerButton('受け取る'));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        '回答を保存できませんでした',
      );
      expect(queryDialog()).toBeVisible();

      vi.mocked(answerDiscordDm).mockRejectedValue(new Error('network'));
      await user.click(await screen.findByRole('button', { name: '受け取る' }));
      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent(
          'サーバーに接続できず、回答を保存できたか確認できませんでした',
        ),
      );
      expect(queryDialog()).toBeVisible();

      vi.mocked(answerDiscordDm).mockReset().mockResolvedValue(ok(undefined));
      await user.click(
        await screen.findByRole('button', { name: '受け取らない' }),
      );
      await expectClosed();
      // 保存できた1回だけ、画面を取り直す
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(answerDiscordDm).toHaveBeenCalledExactlyOnceWith(
        { viewerId: 'user-1', enabled: false },
        false,
      );
    },
  );

  it(
    '応答が途切れたら、同じ回答を裏で送り直し、保存できれば確認を閉じる',
    { meta: { criteria: ['auth.dm.answer-lost'] } },
    async () => {
      const { user } = await setup();
      vi.mocked(answerDiscordDm).mockRejectedValueOnce(new Error('network'));

      await user.click(answerButton('受け取る'));

      await expectClosed();
      const answer = { viewerId: 'user-1', enabled: true };
      expect(vi.mocked(answerDiscordDm).mock.calls).toEqual([
        [answer, false],
        [answer, true],
      ]);
    },
  );

  describe('別のタブで回答済みのとき', () => {
    const MESSAGE = '別の画面ですでに回答済みのため、保存しませんでした';
    beforeEach(() => {
      vi.mocked(answerDiscordDm).mockResolvedValue(
        err({ reason: 'already-answered', message: MESSAGE }),
      );
    });

    it(
      '開いたままの確認から答えると、回答済みで保存できなかったことを示す',
      { meta: { criteria: ['auth.dm.concurrent-answer-error'] } },
      async () => {
        const { user, rerender } = await setup();

        await user.click(answerButton('受け取る'));

        expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE);
        // 答えられないのに、質問だけが残らない
        expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
        // 画面が取り直されて答えが要らなくなっても、読む前に消えない
        rerender(<DiscordDmPrompt userId="user-1" needsAnswer={false} />);
        // 閉じ始めるのは描画の少しあとなので、次の操作を挟んでから確かめる
        await user.tab();
        expect(queryDialog()).toHaveAttribute('data-state', 'open');
        expect(screen.getByRole('alert')).toBeVisible();
      },
    );

    it(
      '「閉じる」でも Escape でも閉じて、アプリの利用を続けられる',
      { meta: { criteria: ['auth.dm.concurrent-answer-dismiss'] } },
      async () => {
        for (const dismiss of DISMISSALS) {
          const { user, unmount } = await setup();
          await user.click(answerButton('受け取る'));
          const close = await screen.findByRole('button', { name: '閉じる' });
          await waitFor(() => expect(close).toHaveFocus());
          expect(screen.queryByRole('button', { name: '受け取る' })).toBeNull();

          await dismiss(user);

          await expectClosed();
          // 開いている画面の設定のスイッチも、別の画面での回答に合わせる
          expect(refresh).toHaveBeenCalledTimes(1);
          refresh.mockClear();
          unmount();
        }
      },
    );
  });

  it(
    'ログインの状態が変わっていたら、保存しなかったことを知らせ、閉じるとページを読み直す',
    { meta: { criteria: ['auth.dm.existing-viewer-changed'] } },
    async () => {
      // Action の文は全操作で共通で、保存しなかったことが伝わらない
      vi.mocked(answerDiscordDm).mockResolvedValue(
        err({ reason: 'viewer-changed', message: 'ログインが必要です' }),
      );
      const reload = vi.fn();
      vi.stubGlobal('location', { reload });
      for (const dismiss of DISMISSALS) {
        const { user, unmount } = await setup();

        await user.click(answerButton('受け取る'));

        expect(await screen.findByRole('alert')).toHaveTextContent(
          'ログインの状態が変わったため、保存しませんでした',
        );
        expect(screen.queryByRole('button', { name: '受け取る' })).toBeNull();
        // 読む前に画面が替わらないよう、閉じるまでは読み直さない
        expect(reload).not.toHaveBeenCalled();

        await dismiss(user);
        await expectClosed();
        expect(reload).toHaveBeenCalledTimes(1);
        reload.mockClear();
        unmount();
      }
    },
  );
});
