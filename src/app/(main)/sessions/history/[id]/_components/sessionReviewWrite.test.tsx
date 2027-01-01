import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import {
  completedSession,
  mockCreator,
  mockKeeper,
} from '../../../[id]/__mocks__/detailMocks';
import { getSessionDetail } from '../../../[id]/adapter';
import {
  endedSessionViewerId,
  endedSessionViews,
  ownReviewFixture,
  playedScenario,
} from '../__mocks__/endedSessionView';
import { loadEndedSessionView } from '../viewModel';
import { EndedSessionDetailContent } from './EndedSessionDetailContent';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import {
  createReviewAction,
  deleteReviewAction,
  updateReviewAction,
} from '@/app/(main)/scenarios/[id]/actions';
import {
  getOwnReview,
  getScenarioReviewStats,
  getUserScenarioPreference,
} from '@/app/(main)/scenarios/[id]/adapter';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getPageViewerId } from '@/lib/pageViewerId';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { EndedSessionView } from '../interface';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock('@/app/(main)/scenarios/[id]/actions');
vi.mock('@/app/(main)/scenarios/[id]/adapter', () => ({
  getOwnReview: vi.fn(),
  getScenarioReviewStats: vi.fn(),
  getUserScenarioPreference: vi.fn(),
}));
vi.mock('../../../[id]/adapter', () => ({ getSessionDetail: vi.fn() }));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/sessions/history',
  useSearchParams: () => new URLSearchParams(),
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 20_000 });

const { completed, reviewed, reviewUnavailable } = endedSessionViews;
const unplayed: EndedSessionView = {
  ...completed,
  ownReview: { ...completed.ownReview, isPlayed: false },
};
const SAVE_ERROR = 'レビューを保存できませんでした';
const SAVE_UNKNOWN =
  'サーバーに接続できず、レビューを保存できたか確認できませんでした';
const VIEWER_FAILURES: SaveFailure[] = [
  { reason: 'unavailable', message: '利用者を確認できませんでした' },
  { reason: 'unregistered', message: 'プロフィールの登録をお願いします' },
];
const WRITTEN = {
  rating: 4,
  openComment: 'よかった',
  spoilerComment: '結末がよい',
};

const open = (view: EndedSessionView = completed) => {
  const QueryWrapper = createQueryTestWrapper({
    queryClient: createTestQueryClient(),
  });
  const { unmount } = render(
    <JotaiProvider>
      <SystemMessage />
      <AuthPromptProvider>
        <EndedSessionDetailContent view={view} />
      </AuthPromptProvider>
    </JotaiProvider>,
    { wrapper: QueryWrapper },
  );
  return { user: userEvent.setup(), unmount };
};
type User = ReturnType<typeof open>['user'];

/** 応答を返すまで、保存を終わらせない。 */
const hold = <Args extends unknown[]>(
  action: (...args: Args) => Promise<Result<void, SaveFailure>>,
) => {
  const response = Promise.withResolvers<Result<void, SaveFailure>>();
  vi.mocked(action).mockReturnValueOnce(response.promise);
  return {
    succeed: () => act(async () => response.resolve(ok(undefined))),
    fail: (error: SaveFailure = { message: SAVE_ERROR }) =>
      act(async () => response.resolve(err(error))),
    /** 応答を受け取れないまま、通信が切れる */
    disconnect: () =>
      act(async () => {
        vi.mocked(action).mockRejectedValue(new TypeError('network error'));
        response.reject(new TypeError('network error'));
      }),
  };
};

const section = () =>
  within(screen.getByRole('region', { name: 'シナリオのレビュー' }));
const button = (name: string) => section().getByRole('button', { name });
const openComment = () =>
  section().getByRole('textbox', { name: /公開コメント/ });
const spoilerComment = () =>
  section().getByRole('textbox', { name: /ネタバレを含む感想/ });
const star = (rating: number) =>
  section().getByRole('radio', { name: `星${rating}つ` });
const ownReview = () =>
  section().getByRole('article', { name: 'あなたのレビュー' });

const fill = async (user: User) => {
  for (const [field, text] of [
    [openComment(), WRITTEN.openComment],
    [spoilerComment(), WRITTEN.spoilerComment],
  ] as const) {
    await user.clear(field);
    await user.click(field);
    await user.paste(text);
  }
  // 星は、押した次の描画でもう一度フォーカスを取る。先に押すと、続けて貼り付けた感想が入らないことがある
  await user.click(star(4));
};
const expectFilled = async () => {
  await waitFor(() => expect(openComment()).toHaveValue(WRITTEN.openComment));
  expect(spoilerComment()).toHaveValue(WRITTEN.spoilerComment);
  expect(star(4)).toBeChecked();
  expect(section().queryByRole('article')).toBeNull();
};
const expectEmptyForm = () => {
  expect(openComment()).toHaveValue('');
  expect(spoilerComment()).toHaveValue('');
  for (const radio of section().getAllByRole('radio'))
    expect(radio).not.toBeChecked();
};

beforeEach(() => {
  // __mocks__ の関数は Storybook のもので、vi.clearAllMocks では消えない。
  for (const action of [
    createReviewAction,
    updateReviewAction,
    deleteReviewAction,
  ])
    vi.mocked(action).mockReset();
  localStorage.clear();
  sessionStorage.clear();
  useAuth.mockReturnValue({
    user: { userId: endedSessionViewerId, nickname: 'あかね', avatar: null },
    isAuthenticated: true,
    isNewUser: false,
  });
});

afterEach(() => vi.restoreAllMocks());

describe('過去のセッションからのレビュー', () => {
  it(
    'まだ投稿していなければ、評価と2つの感想の入力欄と「投稿する」を出す',
    { meta: { criteria: ['sessions.history.detail.review-form'] } },
    () => {
      open();
      expect(section().getAllByRole('radio')).toHaveLength(5);
      expectEmptyForm();
      expect(button('投稿する')).toBeVisible();
      expect(
        section().queryByRole('button', { name: 'キャンセル' }),
      ).toBeNull();
      expect(section().queryByRole('article')).toBeNull();
    },
  );

  it(
    '投稿済みなら、入力欄の代わりに自分のレビューと公開先、編集と削除を出す',
    { meta: { criteria: ['sessions.history.detail.review-own'] } },
    () => {
      open(reviewed);
      const card = within(ownReview());
      expect(card.getByText(/シナリオの詳細に公開中/)).toBeVisible();
      expect(card.getByText(ownReviewFixture.openComment)).toBeVisible();
      expect(card.getByRole('img', { name: '評価 4 / 5' })).toBeVisible();
      expect(card.queryByText(ownReviewFixture.spoilerComment)).toBeNull();
      expect(button('自分のレビューを編集')).toBeVisible();
      expect(button('自分のレビューを削除')).toBeVisible();
      expect(section().queryByRole('textbox')).toBeNull();
    },
  );

  it(
    '自分のレビューを読み込めないときは、そう知らせて入力欄を出さず、ほかの内容は出す',
    { meta: { criteria: ['sessions.history.error.review-load-failed'] } },
    () => {
      open(reviewUnavailable);
      expect(
        section().getByText('レビューを読み込めませんでした'),
      ).toBeVisible();
      expect(section().queryByRole('textbox')).toBeNull();
      expect(
        screen.getByRole('region', { name: 'いっしょに遊んだ人' }),
      ).toBeVisible();
    },
  );

  it(
    'レビューの節があるときだけ、2つの節へ移動する目次を出す',
    { meta: { criteria: ['sessions.history.detail.toc'] } },
    () => {
      const { unmount } = open();
      const toc = within(screen.getByRole('navigation', { name: '目次' }));
      for (const name of ['いっしょに遊んだ人', 'シナリオのレビュー']) {
        const href = toc.getByRole('link', { name }).getAttribute('href');
        expect(document.querySelector(href ?? '')).toBe(
          screen.getByRole('region', { name }),
        );
      }
      unmount();
      open(endedSessionViews.cancelled);
      expect(screen.queryByRole('navigation', { name: '目次' })).toBeNull();
    },
  );

  it(
    '投稿すると、応答を待たずに自分のレビューへ置き換わってフォーカスが移り、このセッションに結び付く',
    {
      meta: {
        criteria: ['sessions.history.detail.review-post'],
      },
    },
    async () => {
      const { user } = open();
      const response = hold(createReviewAction);
      await fill(user);
      await user.click(button('投稿する'));

      await waitFor(() => expect(ownReview()).toHaveFocus());
      expect(within(ownReview()).getByText('よかった')).toBeVisible();
      expect(section().queryByRole('textbox')).toBeNull();
      expect(button('自分のレビューを編集')).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(createReviewAction).toHaveBeenCalledExactlyOnceWith(
        {
          scenarioId: playedScenario.scenarioId,
          sessionId: completed.gameSessionId,
          userReviewId: expect.stringMatching(/^[0-9A-Z]{26}$/),
        },
        WRITTEN,
        false,
      );
      await response.succeed();
      expect(within(ownReview()).getByText('よかった')).toBeVisible();
      await waitFor(() =>
        expect(button('自分のレビューを編集')).toHaveAttribute(
          'aria-disabled',
          'false',
        ),
      );
    },
  );

  it(
    '履歴の詳細から投稿したレビューは、GM と確定した PL ならセッションに結び付き、作成しただけの人と観戦した人では結び付かない',
    { meta: { criteria: ['scenarios.review.post.from-session'] } },
    async () => {
      const player = completedSession.participants.find(
        ({ participantType, participantStatus }) =>
          participantType === 'PLAYER' && participantStatus === 'CONFIRMED',
      );
      if (isNil(player)) throw new Error('確定した PL が要ります');
      const spectator = {
        ...player,
        userId: 'spectator',
        participantType: 'SPECTATOR' as const,
      };
      vi.mocked(getSessionDetail).mockResolvedValue(
        ok({
          ...completedSession,
          participants: [...completedSession.participants, spectator],
        }),
      );
      vi.mocked(getScenarioReviewStats).mockResolvedValue(
        ok({ reviewCount: 0, avgRating: null }),
      );
      vi.mocked(getOwnReview).mockResolvedValue(ok(null));
      vi.mocked(getUserScenarioPreference).mockResolvedValue(
        ok({
          isPlayed: true,
          isLike: false,
          isWatched: false,
          canKeeper: false,
          hadScenario: false,
        }),
      );

      for (const [viewerId, sessionId] of [
        [mockKeeper.userId, completedSession.gameSessionId],
        [player.userId, completedSession.gameSessionId],
        [mockCreator.userId, undefined],
        [spectator.userId, undefined],
      ] as const) {
        vi.mocked(getPageViewerId).mockResolvedValue(viewerId);
        const result = await loadEndedSessionView(
          completedSession.gameSessionId,
        );
        if (!result.success) throw result.error;
        if (result.data.kind !== 'view')
          throw new Error('履歴の詳細が開けません');

        const { user, unmount } = open(result.data.view);
        const response = hold(createReviewAction);
        await fill(user);
        await user.click(button('投稿する'));
        await response.succeed();
        expect(
          vi.mocked(createReviewAction).mock.lastCall?.[0].sessionId,
          viewerId,
        ).toBe(sessionId);
        unmount();
      }
      expect(createReviewAction).toHaveBeenCalledTimes(4);
    },
  );

  it('プレイ済みでなければ投稿の前に確かめ、キャンセルすると入力を保ったまま戻る', async () => {
    const { user } = open(unplayed);
    await fill(user);
    await user.click(button('投稿する'));
    await user.click(await screen.findByRole('button', { name: 'キャンセル' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await expectFilled();
    expect(createReviewAction).not.toHaveBeenCalled();

    const response = hold(createReviewAction);
    await user.click(button('投稿する'));
    await user.click(
      await screen.findByRole('button', { name: 'プレイ済みにして投稿' }),
    );
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(ownReview()).toHaveFocus());
    expect(createReviewAction).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      WRITTEN,
      true,
    );
    await response.succeed();
  });

  it(
    '編集を押すと今の内容の入力欄になり、保存すると新しい内容、キャンセルすると元の内容に戻る',
    { meta: { criteria: ['sessions.history.detail.review-edit'] } },
    async () => {
      const { user } = open(reviewed);
      await user.click(button('自分のレビューを編集'));
      await waitFor(() =>
        expect(openComment()).toHaveValue(ownReviewFixture.openComment),
      );
      expect(spoilerComment()).toHaveValue(ownReviewFixture.spoilerComment);
      expect(star(4)).toBeChecked();
      expect(section().queryByRole('article')).toBeNull();
      await user.click(openComment());
      await user.paste('書きかけ');
      await user.click(button('キャンセル'));
      await waitFor(() => expect(ownReview()).toHaveFocus());
      expect(
        within(ownReview()).getByText(ownReviewFixture.openComment),
      ).toBeVisible();
      expect(updateReviewAction).not.toHaveBeenCalled();

      const response = hold(updateReviewAction);
      await user.click(button('自分のレビューを編集'));
      await fill(user);
      await user.click(button('保存する'));
      expect(within(ownReview()).getByText('よかった')).toBeVisible();
      expect(updateReviewAction).toHaveBeenCalledExactlyOnceWith(
        {
          scenarioId: playedScenario.scenarioId,
          userReviewId: ownReviewFixture.userReviewId,
        },
        WRITTEN,
      );
      await response.succeed();
      expect(within(ownReview()).getByText('よかった')).toBeVisible();
    },
  );

  /** 削除を確定する。2回続けて押しても1回だけ送る。 */
  const confirmDelete = async (user: User) => {
    await user.click(button('自分のレビューを削除'));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'レビューを削除しますか？',
    });
    await user.dblClick(
      within(dialog).getByRole('button', { name: '削除する' }),
    );
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  };

  it(
    '削除を確定すると、応答を待たずに空の入力欄へ置き換わる',
    {
      meta: {
        criteria: ['sessions.history.detail.review-delete'],
        commonEvidence: ['session-review-delete-pending'],
      },
    },
    async () => {
      const { user } = open(reviewed);
      // 編集で開いた内容を、削除したあとの入力欄に残さない。
      await user.click(button('自分のレビューを編集'));
      await user.click(button('キャンセル'));
      const response = hold(deleteReviewAction);
      await confirmDelete(user);
      expect(section().queryByRole('article')).toBeNull();
      expectEmptyForm();
      expect(deleteReviewAction).toHaveBeenCalledExactlyOnceWith(
        {
          scenarioId: playedScenario.scenarioId,
          userReviewId: ownReviewFixture.userReviewId,
        },
        false,
      );
      await response.succeed();
      expectEmptyForm();
      expect(button('投稿する')).toBeVisible();
    },
  );

  it('削除の応答が返るまで、新しいレビューを送らず、送れないことをボタンで示す', async () => {
    const { user } = open({
      ...reviewed,
      ownReview: { ...reviewed.ownReview, isPlayed: false },
    });
    const response = hold(deleteReviewAction);
    await confirmDelete(user);
    expect(button('投稿する')).toHaveAttribute('aria-disabled', 'true');
    await user.click(button('投稿する'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(createReviewAction).not.toHaveBeenCalled();

    await response.succeed();
    expect(button('投稿する')).toHaveAttribute('aria-disabled', 'false');
  });

  it('完了のダイアログから来ると、レビューの節へフォーカスを移す', () => {
    const { pathname } = window.location;
    onTestFinished(() => window.history.replaceState(null, '', pathname));
    window.history.replaceState(null, '', '#session-review');
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    open();
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(
      screen.getByRole('region', { name: 'シナリオのレビュー' }),
    ).toHaveFocus();
  });

  /** 保存を送る4つの操作と、そこまでに押すもの */
  const SAVE_ROUTES = [
    {
      view: completed,
      holdSave: () => hold(createReviewAction),
      submit: '投稿する',
    },
    {
      view: unplayed,
      holdSave: () => hold(createReviewAction),
      submit: '投稿する',
      confirm: 'プレイ済みにして投稿',
    },
    {
      view: unplayed,
      holdSave: () => hold(createReviewAction),
      submit: '投稿する',
      confirm: 'プレイ済みにせず投稿',
    },
    {
      view: reviewed,
      holdSave: () => hold(updateReviewAction),
      submit: '保存する',
    },
  ];
  type SaveRoute = (typeof SAVE_ROUTES)[number];
  const startWriting = async ({ view }: SaveRoute) => {
    const { user, unmount } = open(view);
    if (view === reviewed) await user.click(button('自分のレビューを編集'));
    await fill(user);
    return { user, unmount };
  };
  const send = async (user: User, { submit, confirm }: SaveRoute) => {
    await user.click(button(submit));
    if (!isNil(confirm))
      await user.click(await screen.findByRole('button', { name: confirm }));
    await waitFor(() => expect(ownReview()).toBeVisible());
  };

  it(
    '応答が返るまで、続けて押しても1回だけ送る',
    {
      meta: {
        commonEvidence: [
          'session-review-submit-pending',
          'session-review-post-played-pending',
          'session-review-post-unplayed-pending',
        ],
      },
    },
    async () => {
      for (const route of SAVE_ROUTES) {
        const { user, unmount } = await startWriting(route);
        const action =
          route.view === reviewed ? updateReviewAction : createReviewAction;
        vi.mocked(action).mockClear();
        const response = route.holdSave();
        const submit = button(route.submit);
        if (isNil(route.confirm)) {
          await user.dblClick(submit);
        } else {
          await user.click(submit);
          await user.dblClick(
            await screen.findByRole('button', { name: route.confirm }),
          );
        }
        await waitFor(() => expect(ownReview()).toBeVisible());
        expect(button('自分のレビューを編集')).toHaveAttribute(
          'aria-disabled',
          'true',
        );
        await user.click(button('自分のレビューを編集'));
        expect(ownReview()).toBeVisible();
        await response.succeed();
        expect(action).toHaveBeenCalledOnce();
        unmount();
      }
    },
  );

  it(
    '投稿と編集の保存に失敗すると、内容を保った入力欄に戻って理由を知らせ、もう一度送れる',
    {
      meta: {
        criteria: ['sessions.history.error.review-save'],
        commonEvidence: [
          'session-review-submit-failed',
          'session-review-post-played-failed',
          'session-review-post-unplayed-failed',
        ],
      },
    },
    async () => {
      for (const route of SAVE_ROUTES) {
        const { user, unmount } = await startWriting(route);
        const failed = route.holdSave();
        await send(user, route);
        await failed.fail();
        await expectFilled();
        const alert = section().getByRole('alert');
        expect(alert).toHaveTextContent(SAVE_ERROR);
        expect(alert.nextElementSibling).toContainElement(button(route.submit));

        const retried = route.holdSave();
        await send(user, route);
        await retried.succeed();
        expect(within(ownReview()).getByText('よかった')).toBeVisible();
        expect(section().queryByRole('alert')).toBeNull();
        unmount();
      }
    },
  );

  it(
    '裏で送り直しても応答を受け取れなかったときは、保存できたか確認できないことを、内容を保った入力欄で知らせる',
    {
      meta: {
        commonEvidence: [
          'session-review-submit-unknown',
          'session-review-post-played-unknown',
          'session-review-post-unplayed-unknown',
        ],
      },
    },
    async () => {
      for (const route of SAVE_ROUTES) {
        const { user, unmount } = await startWriting(route);
        const response = route.holdSave();
        await send(user, route);
        await response.disconnect();
        await expectFilled();
        const alert = section().getByRole('alert');
        expect(alert).toHaveTextContent(SAVE_UNKNOWN);
        expect(alert).not.toHaveTextContent('network');
        unmount();
      }
    },
  );

  it(
    '利用者を確認できない障害と未登録では、ログインの案内ではなく、その理由を入力欄で知らせる',
    {
      meta: {
        commonEvidence: [
          'session-review-submit-viewer',
          'session-review-post-played-viewer',
          'session-review-post-unplayed-viewer',
        ],
      },
    },
    async () => {
      for (const route of SAVE_ROUTES) {
        const { user, unmount } = await startWriting(route);
        for (const failure of VIEWER_FAILURES) {
          const response = route.holdSave();
          await send(user, route);
          await response.fail(failure);
          await expectFilled();
          expect(section().getByRole('alert')).toHaveTextContent(
            failure.message,
          );
          expect(screen.queryByText(/ログインが切れた/)).toBeNull();
        }
        unmount();
      }
    },
  );

  it(
    '削除に失敗すると、元のレビューに戻し、画面の上部で知らせる。やり直すと前の知らせは消え、また失敗しても1つだけ出る',
    {
      meta: {
        criteria: [
          'sessions.history.error.review-delete',
          'common.notice.retry-replaces#review-delete',
        ],
        commonEvidence: ['session-review-delete-failed'],
      },
    },
    async () => {
      const { user } = open(reviewed);
      for (const [outcome, message] of [
        ['fail', 'レビューを削除できませんでした'],
        [
          'disconnect',
          'サーバーに接続できず、レビューを削除できたか確認できませんでした',
        ],
      ] as const) {
        const response = hold(deleteReviewAction);
        await confirmDelete(user);
        expect(section().queryByRole('article')).toBeNull();
        expect(screen.queryByText(/レビューを削除でき/)).toBeNull();
        await response[outcome]();
        await waitFor(() => expect(ownReview()).toBeVisible());
        expect(
          within(ownReview()).getByText(ownReviewFixture.openComment),
        ).toBeVisible();
        const notice = await screen.findByText(message);
        expect(notice).toBeVisible();
        expect(notice.closest('[aria-live="polite"]')).not.toBeNull();
        expect(screen.getAllByText(/レビューを削除でき/)).toHaveLength(1);
      }
    },
  );

  it(
    '削除のときに利用者を確認できない障害と未登録では、ログインの案内ではなく、理由を続けて知らせる',
    { meta: { commonEvidence: ['session-review-delete-viewer'] } },
    async () => {
      const { user } = open(reviewed);
      for (const failure of VIEWER_FAILURES) {
        const response = hold(deleteReviewAction);
        await confirmDelete(user);
        await response.fail(failure);
        expect(
          await screen.findByText(
            `レビューを削除できませんでした。${failure.message}`,
          ),
        ).toBeVisible();
        expect(screen.queryByText(/ログインが切れた/)).toBeNull();
        await waitFor(() => expect(ownReview()).toBeVisible());
      }
    },
  );

  it('ログインが切れていたら入力を残して案内を開き、閉じると送信のボタンへ、開き直すと入力が戻る', async () => {
    const { user, unmount } = open();
    const response = hold(createReviewAction);
    await fill(user);
    await user.click(button('投稿する'));
    await response.fail({
      reason: 'unauthenticated',
      message: 'ログインが必要です',
    });
    expect(
      await screen.findByText(
        /ログインが切れたため、レビューを保存できませんでした。入力した内容は残っています。/,
      ),
    ).toBeVisible();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(button('投稿する')).toHaveFocus());
    await expectFilled();
    unmount();

    open();
    await expectFilled();
  });
});
