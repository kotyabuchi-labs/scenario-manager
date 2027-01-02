import { composeStories } from '@storybook/react';
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fn } from 'storybook/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  RecruitmentApplyCardFrame,
  type RecruitmentApplyCardFrameProps,
} from '../../../__mocks__/RecruitmentApplyCardFrame';
import * as stories from './RecruitmentApplyCard.stories';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { err, ok, type Result } from '@/types/result';

import type { ActionFailure } from '@/lib/actionFailure';

vi.mock('@/context', () => ({
  useAuth: () => ({
    user: { userId: 'viewer' },
    isAuthenticated: true,
    isNewUser: false,
  }),
}));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
vi.mock('@/app/(main)/sessions/listQueries', () => ({
  markSessionListsDirty: vi.fn(),
}));

const { Guest } = composeStories(stories);

const createProps = () =>
  ({
    sessionId: 'test-session',
    sessionPhase: 'RECRUITING',
    hasKeeper: true,
    isLoggedIn: true,
    participantStatus: null,
    onApply: fn<RecruitmentApplyCardFrameProps['onApply']>(async () =>
      ok(undefined),
    ),
    onCancel: fn<RecruitmentApplyCardFrameProps['onCancel']>(async () =>
      ok(undefined),
    ),
  }) satisfies RecruitmentApplyCardFrameProps;

const VIEWER_FAILURES = [
  { reason: 'unregistered', message: '登録の案内' },
  { reason: 'unavailable', message: '確認の障害' },
] as const;

/** 承認待ちのカードを描き、取り消しの確認を開く。 */
const openCancelDialog = async (
  user: ReturnType<typeof userEvent.setup>,
  props: Omit<RecruitmentApplyCardFrameProps, 'participantStatus'>,
) => {
  render(<RecruitmentApplyCardFrame {...props} participantStatus="PENDING" />);
  await user.click(screen.getByRole('button', { name: '申請を取り消す' }));
  return screen.findByRole('alertdialog', {
    name: '参加申請を取り消しますか？',
  });
};

describe('募集詳細の参加申請カード', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    null,
    'PENDING',
  ] as const)('初回描画ではカード外のフォーカスを維持する（参加状態: %s）', (participantStatus) => {
    render(<button type="button">募集一覧を開く</button>);
    const previousControl = screen.getByRole('button', {
      name: '募集一覧を開く',
    });
    previousControl.focus();

    render(
      <RecruitmentApplyCardFrame
        {...createProps()}
        participantStatus={participantStatus}
      />,
    );

    expect(previousControl).toHaveFocus();
  });

  it('未申請のフォームを表示し、選択した参加タイプとメッセージを送る', async () => {
    const props = createProps();
    const user = userEvent.setup();
    render(<RecruitmentApplyCardFrame {...props} />);

    expect(
      screen.getByRole('heading', { level: 2, name: '参加を申請する' }),
    ).toBeVisible();

    const group = screen.getByRole('radiogroup', { name: '参加タイプ' });
    expect(
      within(group).getByRole('radio', { name: 'プレイヤー' }),
    ).toBeChecked();
    expect(
      within(group).queryByRole('radio', { name: 'GM' }),
    ).not.toBeInTheDocument();

    const spectator = within(group).getByRole('radio', { name: '観戦者' });
    expect(spectator).toHaveAccessibleDescription('参加人数に含まれません');
    await user.click(spectator);

    const message = screen.getByRole('textbox', { name: /GMへのメッセージ/ });
    expect(message).toHaveAttribute('maxlength', '200');
    await user.type(message, '観戦を希望します');
    await user.click(
      screen.getByRole('button', { name: '観戦者として申請する' }),
    );

    expect(props.onApply).toHaveBeenCalledExactlyOnceWith(
      {
        participantType: 'SPECTATOR',
        applicationMessage: '観戦を希望します',
      },
      false,
    );
  });

  it(
    '送信直後に承認待ちの見出しへフォーカスを移し、成功後に一覧を無効化する',
    { meta: { commonEvidence: ['recruitment-apply-pending'] } },
    async () => {
      const props = createProps();
      const request = Promise.withResolvers<Result<void, ActionFailure>>();
      props.onApply.mockReturnValueOnce(request.promise);
      const user = userEvent.setup();
      render(<RecruitmentApplyCardFrame {...props} />);

      await user.click(
        screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
      );

      expect(
        screen.getByRole('heading', {
          level: 2,
          name: '参加申請の承認をお待ちください',
        }),
      ).toHaveFocus();
      expect(
        screen.queryByRole('button', { name: /として申請する$/ }),
      ).toBeNull();
      expect(
        screen.getByRole('button', { name: '申請を取り消す' }),
      ).toBeDisabled();
      expect(markSessionListsDirty).not.toHaveBeenCalled();

      await act(async () => request.resolve(ok(undefined)));

      expect(
        screen.getByRole('button', { name: '申請を取り消す' }),
      ).toBeEnabled();
      expect(markSessionListsDirty).toHaveBeenCalledTimes(1);
    },
  );

  it(
    '送信が失敗するとエラーを表示し、入力を保ったメッセージ欄へフォーカスを戻す',
    { meta: { commonEvidence: ['recruitment-apply-failed'] } },
    async () => {
      const props = createProps();
      const request = Promise.withResolvers<Result<void, ActionFailure>>();
      props.onApply.mockReturnValueOnce(request.promise);
      const user = userEvent.setup();
      render(<RecruitmentApplyCardFrame {...props} />);

      await user.click(screen.getByRole('radio', { name: '観戦者' }));
      await user.type(
        screen.getByRole('textbox', { name: /GMへのメッセージ/ }),
        '次回の参考にしたいです',
      );
      await user.click(
        screen.getByRole('button', { name: '観戦者として申請する' }),
      );
      const pending = { name: '参加申請の承認をお待ちください' };
      expect(screen.getByRole('heading', pending)).toBeVisible();

      await act(async () =>
        request.resolve(err({ message: '申請を送信できませんでした' })),
      );

      expect(screen.queryByRole('heading', pending)).not.toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(
        '申請を送信できませんでした',
      );
      expect(screen.getByRole('radio', { name: '観戦者' })).toBeChecked();
      const message = screen.getByRole('textbox', { name: /GMへのメッセージ/ });
      expect(message).toHaveValue('次回の参考にしたいです');
      expect(message).toHaveFocus();
      expect(markSessionListsDirty).not.toHaveBeenCalled();
    },
  );

  it(
    '応答が途切れると裏で送り直して申請を済ませ、それでも届かなければ、確認できなかったことを伝えて入力を残す',
    {
      meta: {
        criteria: [
          'sessions.participation.error.answer-lost',
          'sessions.participation.error.no-answer',
        ],
        commonEvidence: ['recruitment-apply-unknown'],
      },
    },
    async () => {
      const user = userEvent.setup();
      const lost = new TypeError('Failed to fetch');
      const props = createProps();
      const apply = { name: 'プレイヤーとして申請する' };
      const pending = { name: '参加申請の承認をお待ちください' };
      props.onApply.mockRejectedValueOnce(lost);
      const view = render(<RecruitmentApplyCardFrame {...props} />);
      await user.click(screen.getByRole('button', apply));
      await waitFor(() => expect(markSessionListsDirty).toHaveBeenCalledOnce());
      expect(screen.getByRole('heading', pending)).toBeVisible();
      expect(screen.queryByRole('alert')).toBeNull();
      const [first = [], second = []]: unknown[][] = props.onApply.mock.calls;
      expect(second).toEqual([...first.slice(0, -1), true]);
      view.unmount();

      props.onApply.mockRejectedValue(lost);
      render(<RecruitmentApplyCardFrame {...props} />);
      const message = screen.getByRole('textbox', { name: /GMへのメッセージ/ });
      await user.type(message, '楽しみです');
      await user.click(screen.getByRole('button', apply));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'サーバーに接続できず、参加を申請できたか確認できませんでした',
      );
      expect(
        screen.getByRole('textbox', { name: /GMへのメッセージ/ }),
      ).toHaveValue('楽しみです');
      expect(screen.queryByRole('heading', pending)).toBeNull();
    },
  );

  it('締め切り後に申請を取り消すと、締め切りの見出しへフォーカスを移す', async () => {
    const props = { ...createProps(), sessionPhase: 'PREPARATION' as const };
    const user = userEvent.setup();
    const dialog = await openCancelDialog(user, props);
    await user.click(
      within(dialog).getByRole('button', { name: '申請を取り消す' }),
    );

    const heading = await screen.findByRole('heading', {
      name: '募集を締め切りました',
    });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(heading).toHaveFocus();
  });

  it('募集を締め切っているときは申請フォームを表示しない', () => {
    render(
      <RecruitmentApplyCardFrame
        {...createProps()}
        sessionPhase="PREPARATION"
      />,
    );

    expect(
      screen.getByRole('heading', { name: '募集を締め切りました' }),
    ).toBeVisible();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('未ログインの送信ではログイン案内を表示する', async () => {
    const { onApply } = createProps();
    const user = userEvent.setup();
    render(<Guest onApply={onApply} />);

    await user.click(
      screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
    );

    expect(await screen.findByRole('dialog')).toHaveTextContent(
      '参加申請にはログインが必要です。',
    );
    expect(onApply).not.toHaveBeenCalled();
  });

  it('GM がいないときは GM を選べ、申請ボタンが選択に追従する', async () => {
    const user = userEvent.setup();
    render(<RecruitmentApplyCardFrame {...createProps()} hasKeeper={false} />);

    const keeper = screen.getByRole('radio', { name: 'GM' });
    await user.click(keeper);

    expect(keeper).toBeChecked();
    expect(
      screen.getByRole('button', { name: 'GMとして申請する' }),
    ).toBeVisible();
  });

  it('申請の取り消しは確認操作で実行され、成功すると申請フォームの見出しへフォーカスを移す', async () => {
    const props = createProps();
    const user = userEvent.setup();
    render(
      <RecruitmentApplyCardFrame {...props} participantStatus="PENDING" />,
    );

    await user.click(screen.getByRole('button', { name: '申請を取り消す' }));

    const dialog = await screen.findByRole('alertdialog', {
      name: '参加申請を取り消しますか？',
    });
    expect(props.onCancel).not.toHaveBeenCalled();
    await user.click(
      within(dialog).getByRole('button', { name: '申請を取り消す' }),
    );

    expect(props.onCancel).toHaveBeenCalledExactlyOnceWith(
      props.sessionId,
      {},
      false,
    );
    expect(
      await screen.findByRole('heading', { name: '参加を申請する' }),
    ).toHaveFocus();
  });

  it('申請したあとに別の募集を開くと、その募集の参加状態を表示する', async () => {
    const props = createProps();
    const user = userEvent.setup();
    const { rerender } = render(<RecruitmentApplyCardFrame {...props} />);
    await user.click(
      screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
    );
    expect(
      await screen.findByRole('button', { name: '申請を取り消す' }),
    ).toBeEnabled();

    rerender(
      <RecruitmentApplyCardFrame {...props} sessionId="別のセッション" />,
    );

    expect(
      screen.getByRole('heading', { name: '参加を申請する' }),
    ).toBeVisible();
  });

  it(
    '利用者を確認できないと、ログインの案内は開かずに理由を出し、入力を残す',
    { meta: { commonEvidence: ['recruitment-apply-viewer'] } },
    async () => {
      const user = userEvent.setup();
      const props = createProps();
      for (const failure of VIEWER_FAILURES) {
        props.onApply.mockResolvedValueOnce(err(failure));
        const view = render(
          <AuthPromptProvider>
            <RecruitmentApplyCardFrame {...props} />
          </AuthPromptProvider>,
        );
        const message = () =>
          screen.getByRole('textbox', { name: /GMへのメッセージ/ });
        await user.type(message(), '楽しみです');
        await user.click(
          screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
        );

        expect(await screen.findByRole('alert')).toHaveTextContent(
          failure.message,
        );
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(message()).toHaveValue('楽しみです');
        expect(
          screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
        ).toBeEnabled();
        view.unmount();
      }
    },
  );

  it(
    '取り消しの応答を待つ間は、重ねて送ることも閉じることもできない',
    { meta: { commonEvidence: ['recruitment-cancel-pending'] } },
    async () => {
      const props = createProps();
      const request = Promise.withResolvers<Result<void, ActionFailure>>();
      props.onCancel.mockReturnValueOnce(request.promise);
      const user = userEvent.setup();
      const dialog = await openCancelDialog(user, props);
      const confirm = within(dialog).getByRole('button', {
        name: /申請を取り消す/,
      });

      await user.click(confirm);
      await user.click(confirm);
      await user.keyboard('{Escape}');

      // 閉じる処理は少し遅れて画面に出るので、閉じないことを間を置いて確かめる
      await expect(
        waitFor(() => expect(dialog).not.toBeVisible(), { timeout: 300 }),
      ).rejects.toThrow();
      expect(props.onCancel).toHaveBeenCalledOnce();
      expect(
        within(dialog).getByRole('button', { name: '戻る' }),
      ).toBeDisabled();

      await act(async () => request.resolve(ok(undefined)));
      expect(
        await screen.findByRole('heading', { name: '参加を申請する' }),
      ).toBeVisible();
    },
  );

  it(
    '取り消しに失敗すると、ダイアログに失敗の文を出し、申請は承認待ちのまま残る',
    { meta: { commonEvidence: ['recruitment-cancel-failed'] } },
    async () => {
      const props = createProps();
      const message = '参加申請を取り消せませんでした';
      props.onCancel.mockResolvedValueOnce(err({ message }));
      const user = userEvent.setup();
      const dialog = await openCancelDialog(user, props);
      await user.click(
        within(dialog).getByRole('button', { name: '申請を取り消す' }),
      );

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        message,
      );
      await user.click(within(dialog).getByRole('button', { name: '戻る' }));
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(
        screen.getByRole('heading', { name: '参加申請の承認をお待ちください' }),
      ).toBeVisible();
      expect(markSessionListsDirty).not.toHaveBeenCalled();
    },
  );

  it(
    '取り消しの応答が届かなければ裏で送り直し、それでも届かなければ、確認できなかったことを伝えてもう一度実行できる',
    { meta: { commonEvidence: ['recruitment-cancel-unknown'] } },
    async () => {
      const props = createProps();
      props.onCancel.mockRejectedValue(new TypeError('Failed to fetch'));
      const user = userEvent.setup();
      const dialog = await openCancelDialog(user, props);
      await user.click(
        within(dialog).getByRole('button', { name: '申請を取り消す' }),
      );

      const alert = await within(dialog).findByRole('alert');
      expect(alert).toHaveTextContent(
        'サーバーに接続できず、参加申請を取り消せたか確認できませんでした',
      );
      expect(alert).not.toHaveTextContent('Failed to fetch');
      expect(
        props.onCancel.mock.calls.map(([, , isResend]) => isResend),
      ).toEqual([false, true, true]);

      props.onCancel.mockResolvedValue(ok(undefined));
      await user.click(
        within(dialog).getByRole('button', { name: '申請を取り消す' }),
      );
      expect(
        await screen.findByRole('heading', { name: '参加を申請する' }),
      ).toBeVisible();
    },
  );

  it(
    '利用者を確認できないために取り消せないと、ダイアログに理由を出し、もう一度実行できる',
    { meta: { commonEvidence: ['recruitment-cancel-viewer'] } },
    async () => {
      const user = userEvent.setup();
      for (const failure of VIEWER_FAILURES) {
        const props = createProps();
        props.onCancel.mockResolvedValueOnce(err(failure));
        const dialog = await openCancelDialog(user, props);
        const confirm = within(dialog).getByRole('button', {
          name: '申請を取り消す',
        });
        await user.click(confirm);

        expect(await within(dialog).findByRole('alert')).toHaveTextContent(
          failure.message,
        );
        expect(confirm).toBeEnabled();
        cleanup();
      }
    },
  );

  it(
    'ログインが切れていたら案内を開き、ログインし直すと入力が戻って申請できる',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#recruitment-apply',
          'common.login-expired.restore#recruitment-apply',
          'common.login-expired.focus#recruitment-apply',
          'common.login-expired.discard#recruitment-apply',
        ],
      },
    },
    async () => {
      blurDisabledElements();
      window.localStorage.clear();
      const user = userEvent.setup();
      const expired = err({
        reason: 'unauthenticated',
        message: 'ログインが必要です',
      } as const);
      const onApply = vi
        .fn<RecruitmentApplyCardFrameProps['onApply']>()
        .mockResolvedValueOnce(expired)
        .mockResolvedValueOnce(expired)
        .mockResolvedValueOnce(ok(undefined));
      const open = () =>
        render(
          <JotaiProvider>
            <SystemMessage />
            <AuthPromptProvider>
              <RecruitmentApplyCardFrame {...createProps()} onApply={onApply} />
            </AuthPromptProvider>
          </JotaiProvider>,
        );
      const message = () =>
        screen.getByRole('textbox', { name: /^GMへのメッセージ/ });
      const apply = () =>
        user.click(screen.getByRole('button', { name: /として申請する$/ }));
      const page = open();
      await user.click(screen.getByRole('radio', { name: /^観戦/ }));
      await user.type(message(), 'よろしくお願いします');
      await apply();

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        'ログインが切れたため、参加を申請できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
      );
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      await closeLoginPrompt(user);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(message()).toHaveValue('よろしくお願いします');
      expect(screen.queryByRole('alert')).toBeNull();
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: '観戦者として申請する' }),
        ).toHaveFocus(),
      );

      page.unmount();
      const reopened = open();
      expect(
        await screen.findByText('ログインの前に入力していた内容を戻しました'),
      ).toBeVisible();
      expect(message()).toHaveValue('よろしくお願いします');
      await apply();
      await waitFor(() => expect(onApply).toHaveBeenCalledTimes(2));
      const [first, second] = onApply.mock.calls;
      expect(second).toEqual(first);

      // もう一度切れても、同じ画面のままログインし直して申請できれば、残した入力は消える
      await closeLoginPrompt(user);
      expect(window.localStorage.length).toBeGreaterThan(0);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await apply();
      await waitFor(() => expect(window.localStorage).toHaveLength(0));
      expect(onApply).toHaveBeenCalledTimes(3);
      reopened.unmount();
      open();
      expect(message()).toHaveValue('');
    },
  );
});
