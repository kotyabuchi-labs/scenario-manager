import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createReviewAction,
  deleteReviewAction,
  updateReviewAction,
} from '../actions';
import { getScenarioDetailSections } from '../sections';
import { ScenarioDetailPanel } from './ScenarioDetailPanel';
import {
  reviewFixture,
  reviewPageOf,
  scenarioFixture,
} from './ScenarioDetailPanel/fixtures';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { err, ok, type Result } from '@/types/result';

import type { ComponentProps } from 'react';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { ReviewWithUser } from '../interface';

const { refresh, useAuth } = vi.hoisted(() => ({
  refresh: vi.fn(),
  useAuth: vi.fn(),
}));
vi.mock('../actions');
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/scenarios',
  useRouter: () => ({ refresh }),
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 20_000 });

const VIEWER = { userId: 'viewer', nickname: 'わたし', avatar: null };
const SAVE_ERROR = 'レビューを保存できませんでした';
const SAVE_UNKNOWN =
  'サーバーに接続できず、レビューを保存できたか確認できませんでした';
const VIEWER_FAILURES: SaveFailure[] = [
  { reason: 'unavailable', message: '利用者を確認できませんでした' },
  { reason: 'unregistered', message: 'プロフィールの登録をお願いします' },
];
const EXPIRED: SaveFailure = {
  reason: 'unauthenticated',
  message: 'ログインが必要です',
};

const others: ReviewWithUser = { ...reviewFixture, openComment: '人の感想' };
const older: ReviewWithUser = {
  ...reviewFixture,
  userReviewId: '01K0000000000000000000REV4',
  userId: 'u-old',
  openComment: '古い感想',
  spoilerComment: null,
  createdAt: '2026-06-01T12:00:00Z',
  user: { ...reviewFixture.user, userId: 'u-old', nickname: 'もふもふ' },
};
const own: ReviewWithUser = {
  ...reviewFixture,
  userReviewId: '01K0000000000000000000REV3',
  userId: VIEWER.userId,
  rating: 3,
  openComment: '前の感想',
  spoilerComment: '前の結末',
  user: { ...reviewFixture.user, ...VIEWER, image: null },
};

type OpenOptions = Partial<ComponentProps<typeof ScenarioDetailPanel>> & {
  reviews?: ReviewWithUser[];
};
const open = ({ reviews = [others], ...props }: OpenOptions = {}) => {
  const QueryWrapper = createQueryTestWrapper({
    queryClient: createTestQueryClient(),
  });
  const isLoggedIn = props.isLoggedIn ?? true;
  useAuth.mockReturnValue({
    user: isLoggedIn ? VIEWER : null,
    isAuthenticated: isLoggedIn,
    isNewUser: false,
  });
  const ui = (
    <JotaiProvider>
      <SystemMessage />
      <AuthPromptProvider>
        <ScenarioDetailPanel
          canEdit={false}
          scenario={scenarioFixture}
          sections={getScenarioDetailSections(scenarioFixture)}
          nextSession={null}
          playedCount={0}
          isFavorite={false}
          isPlayed={true}
          hasOwnReview={reviews.includes(own)}
          now="2026-12-01T00:00:00.000Z"
          onSetFavorite={async () => ok(undefined)}
          onSetPlayed={async () => ok(undefined)}
          sessions={[]}
          videos={[]}
          registrableSessions={[]}
          reviewPage={reviewPageOf(reviews)}
          isLoggedIn={isLoggedIn}
          {...(isLoggedIn ? { currentUserId: VIEWER.userId } : {})}
          {...props}
        />
      </AuthPromptProvider>
    </JotaiProvider>
  );
  const view = render(ui, { wrapper: QueryWrapper });
  return { user: userEvent.setup(), unmount: view.unmount };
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
    /** 裏で送り直しても、応答を受け取れない */
    disconnect: () =>
      act(async () => {
        vi.mocked(action).mockRejectedValue(new Error('network'));
        response.reject(new Error('network'));
      }),
    /** 応答は受け取れなかったが、裏で送り直したら結果が届く */
    answerOnResend: (result: Result<void, SaveFailure>) =>
      act(async () => {
        vi.mocked(action).mockResolvedValueOnce(result);
        response.reject(new Error('network'));
      }),
  };
};

const section = () => screen.getByRole('region', { name: 'レビュー' });
// ダイアログを開いている間は、後ろの画面が aria-hidden になる。
const inSection = () => within(document.getElementById('reviews') ?? section());
const comments = () =>
  inSection()
    .queryAllByRole('article', { hidden: true })
    .map((card) => card.querySelector('p')?.textContent);
const count = () =>
  inSection().getByRole('heading', { level: 2, hidden: true })
    .nextElementSibling?.textContent;
const writeButton = () =>
  inSection().queryByRole('button', { name: 'レビューを書く', hidden: true });
const press = async (user: User, name: string) =>
  user.click(await screen.findByRole('button', { name }));
const form = (name = 'レビューを書く') => screen.findByRole('dialog', { name });
/** 開き直したフォームの知らせ。閉じかけの前のフォームをつかまないよう、フォームから探し直す */
const formAlert = (name = 'レビューを書く') =>
  waitFor(() =>
    within(screen.getByRole('dialog', { name })).getByRole('alert'),
  );
const closed = (role: 'dialog' | 'alertdialog' = 'dialog') =>
  waitFor(() => expect(screen.queryByRole(role)).toBeNull());
const openComment = () => screen.getByRole('textbox', { name: /公開コメント/ });
const spoilerComment = () =>
  screen.getByRole('textbox', { name: /ネタバレを含む感想/ });
const star = (rating: number) =>
  screen.getByRole('radio', { name: `星${rating}つ` });
const playedButton = () =>
  screen.getByRole('button', { name: 'プレイ済み', hidden: true });

/** フォームを開いて、評価と感想を書く。 */
const fill = async (user: User) => {
  await press(user, 'レビューを書く');
  await form();
  await user.click(openComment());
  await user.paste('よかった');
  await user.click(spoilerComment());
  await user.paste('結末がよい');
  // 星は、押した次の描画でもう一度フォーカスを取る。先に押すと、続けて貼り付けた感想が入らないことがある
  await user.click(star(4));
};
const WRITTEN = {
  rating: 4,
  openComment: 'よかった',
  spoilerComment: '結末がよい',
};
const expectFilled = async (name?: string) => {
  // 送信が終わって一覧が元に戻るのを先に待つ。先にフォームを探すと、閉じかけの前のフォームをつかむ。
  // 戻るまでは、続けて送ることもできない
  await waitFor(() => expect(comments()).not.toContain('よかった'));
  await form(name);
  await waitFor(() => expect(star(4)).toBeChecked());
  expect(openComment()).toHaveValue('よかった');
  expect(spoilerComment()).toHaveValue('結末がよい');
};

beforeEach(() => {
  // __mocks__ の関数は Storybook のもので、vi.clearAllMocks では消えない。
  for (const action of [
    createReviewAction,
    updateReviewAction,
    deleteReviewAction,
  ])
    vi.mocked(action).mockReset();
  refresh.mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => vi.restoreAllMocks());

describe('レビューの投稿', () => {
  it(
    '「レビューを書く」は、まだ投稿していないときだけ出す',
    { meta: { criteria: ['scenarios.review.post.entry'] } },
    () => {
      const { unmount } = open();
      expect(writeButton()).toBeVisible();
      unmount();
      const posted = open({ reviews: [own, others] });
      expect(writeButton()).toBeNull();
      posted.unmount();
      // 自分のレビューが、まだ読み込んでいない続きにあるとき
      open({ hasOwnReview: true });
      expect(writeButton()).toBeNull();
    },
  );

  it(
    '未ログインで「レビューを書く」を押すと、ログインの案内を開く',
    {
      meta: {
        criteria: ['scenarios.review.access.guest-write-prompts-login'],
      },
    },
    async () => {
      const { user } = open({ isLoggedIn: false });
      await press(user, 'レビューを書く');
      expect(
        await screen.findByText('レビューを書くにはログインが必要です。'),
      ).toBeVisible();
      expect(screen.queryByRole('textbox')).toBeNull();
    },
  );

  it(
    'フォームに評価と2つの感想があり、どれも空のまま投稿できる',
    {
      meta: {
        criteria: [
          'scenarios.review.post.form',
          'scenarios.review.post.played-skip-confirm',
        ],
      },
    },
    async () => {
      const { user } = open();
      const response = hold(createReviewAction);
      await press(user, 'レビューを書く');
      expect(within(await form()).getAllByRole('radio')).toHaveLength(5);
      expect(openComment()).toHaveValue('');
      expect(spoilerComment()).toHaveValue('');

      await press(user, '投稿する');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      await closed();
      expect(createReviewAction).toHaveBeenCalledExactlyOnceWith(
        {
          scenarioId: scenarioFixture.scenarioId,
          userReviewId: expect.stringMatching(/^[0-9A-Z]{26}$/),
        },
        { rating: null, openComment: null, spoilerComment: null },
        false,
      );
      await response.succeed();
      // 保存した内容を、サーバーから取り直す
      expect(refresh).toHaveBeenCalledOnce();
    },
  );

  it(
    '応答を待たずに一覧の先頭と件数に反映し、投稿したレビューへフォーカスを移す。送信中は続けて操作できない',
    {
      meta: {
        criteria: [
          'scenarios.review.post.shows',
          'scenarios.review.submit.no-double-submit#post',
        ],
        commonEvidence: ['review-submit-pending'],
      },
    },
    async () => {
      const { user } = open();
      const response = hold(createReviewAction);
      await fill(user);
      await user.dblClick(screen.getByRole('button', { name: '投稿する' }));

      await closed();
      expect(comments()).toEqual(['よかった', '人の感想']);
      expect(count()).toBe('2件');
      expect(writeButton()).toBeNull();
      const card = screen.getByRole('article', {
        name: 'わたしさんのレビュー',
      });
      await waitFor(() => expect(card).toHaveFocus());
      expect(
        within(card).getByRole('img', { name: '評価 4 / 5' }),
      ).toBeVisible();
      expect(within(card).queryByText('結末がよい')).toBeNull();

      const removeButton = screen.getByRole('button', {
        name: '自分のレビューを削除',
      });
      expect(removeButton).toHaveAttribute('aria-disabled', 'true');
      await user.click(removeButton);
      await press(user, '自分のレビューを編集');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(createReviewAction).toHaveBeenCalledOnce();

      await response.succeed();
      expect(comments()).toEqual(['よかった', '人の感想']);
      expect(count()).toBe('2件');
      // カードを作り直すと、中のボタンのフォーカスが失われる。
      expect(
        screen.getByRole('button', { name: '自分のレビューを編集' }),
      ).toHaveFocus();
      await waitFor(() =>
        expect(removeButton).toHaveAttribute('aria-disabled', 'false'),
      );
    },
  );

  it(
    '評価順で並べているときに投稿すると、新着順に戻して先頭に出す',
    { meta: { criteria: ['scenarios.review.post.shows-newest'] } },
    async () => {
      // 新着順を取り直した結果には、投稿したレビューが含まれる。
      const postedReview = () => ({
        ...own,
        ...WRITTEN,
        userReviewId:
          vi.mocked(createReviewAction).mock.lastCall?.[0].userReviewId ?? '',
      });
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
        Response.json(
          reviewPageOf(
            String(url).includes('rating_high')
              ? [older, others]
              : [postedReview(), others, older],
          ),
        ),
      );
      const { user } = open({ reviews: [others, older] });
      const sort = screen.getByRole('combobox', { name: 'コメントの並び順' });
      await user.click(sort);
      await user.click(await screen.findByRole('option', { name: '高評価順' }));
      await waitFor(() => expect(comments()).toEqual(['古い感想', '人の感想']));

      const response = hold(createReviewAction);
      await fill(user);
      await press(user, '投稿する');
      expect(comments()).toEqual(['よかった', '古い感想', '人の感想']);
      await response.succeed();
      await waitFor(() =>
        expect(comments()).toEqual(['よかった', '人の感想', '古い感想']),
      );
      expect(sort).toHaveTextContent('新着順');
    },
  );

  /** 投稿するとプレイ済みにするかを聞かれ、キャンセルするとフォームに戻る */
  const expectPlayedConfirm = async (isPlayed: false | null) => {
    const { user } = open({ isPlayed });
    await fill(user);
    await press(user, '投稿する');
    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'プレイ済みにしますか？',
      }),
    );
    expect(
      dialog.getAllByRole('button').map(({ textContent }) => textContent),
    ).toEqual(['プレイ済みにして投稿', 'プレイ済みにせず投稿', 'キャンセル']);

    await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
    await closed('alertdialog');
    await expectFilled();
    expect(createReviewAction).not.toHaveBeenCalled();
    expect(comments()).toEqual(['人の感想']);
  };

  it(
    'プレイ済みでないときは、プレイ済みにするかを確かめ、キャンセルするとフォームに戻る',
    { meta: { criteria: ['scenarios.review.post.played-confirm'] } },
    async () => {
      await expectPlayedConfirm(false);
    },
  );

  it('プレイ済みかを確かめられなかったときも、プレイ済みにするかを確かめる', async () => {
    await expectPlayedConfirm(null);
  });

  /** 確認の選択肢を押すと、応答を待たずに一覧とプレイ済みのボタンへ反映する */
  const expectPostedFromConfirm = async (name: string, isMarked: boolean) => {
    const { user } = open({ isPlayed: false });
    const response = hold(createReviewAction);
    await fill(user);
    await press(user, '投稿する');
    await user.dblClick(await screen.findByRole('button', { name }));
    await closed('alertdialog');
    await closed();

    expect(createReviewAction).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      WRITTEN,
      isMarked,
    );
    expect(comments()).toEqual(['よかった', '人の感想']);
    await waitFor(() =>
      expect(
        screen.getByRole('article', { name: 'わたしさんのレビュー' }),
      ).toHaveFocus(),
    );
    expect(playedButton()).toHaveAttribute('aria-pressed', String(isMarked));
    await response.succeed();
  };

  it(
    '「プレイ済みにして投稿」では、応答を待たずにレビューを載せてプレイ済みにする',
    {
      meta: {
        criteria: ['scenarios.review.post.played-confirm-marks'],
        commonEvidence: ['review-post-played-pending'],
      },
    },
    async () => {
      await expectPostedFromConfirm('プレイ済みにして投稿', true);
    },
  );

  it(
    '「プレイ済みにせず投稿」では、レビューだけを載せてプレイ済みは変えない',
    {
      meta: {
        criteria: ['scenarios.review.post.played-confirm-marks'],
        commonEvidence: ['review-post-unplayed-pending'],
      },
    },
    async () => {
      await expectPostedFromConfirm('プレイ済みにせず投稿', false);
    },
  );

  /** 投稿を送る3つのボタンと、そこまでに押すもの */
  const POST_ROUTES = [
    { isPlayed: true, buttons: ['投稿する'] },
    { isPlayed: false, buttons: ['投稿する', 'プレイ済みにして投稿'] },
    { isPlayed: false, buttons: ['投稿する', 'プレイ済みにせず投稿'] },
  ];
  const send = async (user: User, buttons: string[]) => {
    for (const name of buttons) await press(user, name);
    await waitFor(() => expect(count()).toBe('2件'));
  };

  it(
    '保存に失敗すると、一覧・件数・プレイ済みを戻し、入力を保ったフォームで知らせて、もう一度送れる',
    {
      meta: {
        criteria: [
          'scenarios.review.error.save-failed-message',
          'scenarios.review.error.played-post-failed-message',
          'scenarios.review.a11y.form-errors#save-failure',
        ],
        commonEvidence: [
          'review-submit-failed',
          'review-post-played-failed',
          'review-post-unplayed-failed',
        ],
      },
    },
    async () => {
      for (const { isPlayed, buttons } of POST_ROUTES) {
        const { user, unmount } = open({ isPlayed });
        await fill(user);
        const response = hold(createReviewAction);
        await send(user, buttons);
        await response.fail();

        await expectFilled();
        expect(await formAlert()).toHaveTextContent(SAVE_ERROR);
        await waitFor(() => expect(comments()).toEqual(['人の感想']));
        expect(count()).toBe('1件');
        expect(playedButton()).toHaveAttribute(
          'aria-pressed',
          String(isPlayed),
        );

        const retried = hold(createReviewAction);
        await send(user, buttons);
        await retried.succeed();
        await closed();
        expect(comments()).toEqual(['よかった', '人の感想']);
        unmount();
      }
    },
  );

  it(
    '裏で送り直しても応答を受け取れなかったときは、保存できたか確認できないことを、入力を保ったフォームで知らせる',
    {
      meta: {
        criteria: ['scenarios.review.error.save-no-answer'],
        commonEvidence: [
          'review-submit-unknown',
          'review-post-played-unknown',
          'review-post-unplayed-unknown',
        ],
      },
    },
    async () => {
      for (const { isPlayed, buttons } of POST_ROUTES) {
        const { user, unmount } = open({ isPlayed });
        await fill(user);
        const response = hold(createReviewAction);
        await send(user, buttons);
        await response.disconnect();
        await expectFilled();
        const alert = await formAlert();
        expect(alert).toHaveTextContent(SAVE_UNKNOWN);
        expect(alert).not.toHaveTextContent('network');

        const retried = hold(createReviewAction);
        await send(user, buttons);
        await retried.succeed();
        await closed();
        expect(comments()).toContain('よかった');
        unmount();
      }
    },
  );

  it(
    '利用者を確認できない障害と未登録では、ログインの案内ではなく、その理由をフォームに出す',
    {
      meta: {
        commonEvidence: [
          'review-submit-viewer',
          'review-post-played-viewer',
          'review-post-unplayed-viewer',
        ],
      },
    },
    async () => {
      for (const { isPlayed, buttons } of POST_ROUTES) {
        const { user, unmount } = open({ isPlayed });
        await fill(user);
        for (const failure of VIEWER_FAILURES) {
          const response = hold(createReviewAction);
          await send(user, buttons);
          await response.fail(failure);
          await expectFilled();
          expect(await formAlert()).toHaveTextContent(failure.message);
          expect(screen.queryByText(/ログインが切れた/)).toBeNull();
        }
        unmount();
      }
    },
  );

  it(
    '投稿済みで拒否されたときは、その理由をフォームに出す',
    { meta: { criteria: ['scenarios.review.error.already-posted'] } },
    async () => {
      const { user } = open();
      const response = hold(createReviewAction);
      await fill(user);
      await press(user, '投稿する');
      await response.fail({ message: 'このシナリオのレビューは投稿済みです' });
      expect(await formAlert()).toHaveTextContent(
        'このシナリオのレビューは投稿済みです',
      );
      // 応答の届かなかった前の投稿が済んでいれば、取り直した一覧に出る
      expect(refresh).toHaveBeenCalledOnce();
    },
  );

  it(
    '投稿に失敗して開き直したフォームを閉じると、「レビューを書く」にフォーカスが戻る',
    { meta: { criteria: ['scenarios.review.a11y.dialog'] } },
    async () => {
      const { user } = open();
      await fill(user);
      const response = hold(createReviewAction);
      await press(user, '投稿する');
      await closed();
      await waitFor(() =>
        expect(
          screen.getByRole('article', { name: 'わたしさんのレビュー' }),
        ).toHaveFocus(),
      );
      await response.fail();
      await expectFilled();

      await user.keyboard('{Escape}');
      await closed();
      await waitFor(() => expect(writeButton()).toHaveFocus());
    },
  );

  it(
    '2001文字以上の感想は送らず、該当する欄に理由を結び付ける',
    {
      meta: {
        criteria: [
          'scenarios.review.validation.comment-length-message',
          'scenarios.review.a11y.form-errors#field',
        ],
      },
    },
    async () => {
      const { user } = open();
      await press(user, 'レビューを書く');
      await form();
      for (const field of [openComment(), spoilerComment()]) {
        await user.click(field);
        await user.paste('あ'.repeat(2001));
      }
      await press(user, '投稿する');

      await waitFor(() => expect(openComment()).toBeInvalid());
      expect(openComment()).toHaveAccessibleDescription(
        '公開コメントは2000文字以内で入力してください',
      );
      expect(spoilerComment()).toBeInvalid();
      expect(spoilerComment()).toHaveAccessibleDescription(
        'ネタバレコメントは2000文字以内で入力してください',
      );
      expect(createReviewAction).not.toHaveBeenCalled();
    },
  );

  it(
    'ログインが切れていたら、入力を残してログインの案内を開き、ログインし直して開くと入力が戻る',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#review-post',
          'common.login-expired.restore#review-post',
          'common.login-expired.focus#review-post',
          'common.login-expired.discard#review-post',
        ],
      },
    },
    async () => {
      blurDisabledElements();
      const { user, unmount } = open();
      const response = hold(createReviewAction);
      await fill(user);
      await press(user, '投稿する');
      await response.fail(EXPIRED);
      expect(
        await screen.findByText(
          /ログインが切れたため、レビューを保存できませんでした。入力した内容は残っています。/,
        ),
      ).toBeVisible();
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      expect(comments()).toEqual(['人の感想']);
      await user.keyboard('{Escape}');
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '投稿する' })).toHaveFocus(),
      );
      await expectFilled();
      unmount();

      // レビューを読み込めずフォームを出せない間は、残した入力を使わずに置いておく。
      const { unmount: unmountFailed } = open({ reviewPage: null });
      expect(await screen.findByText(/読み込めませんでした/)).toBeVisible();
      unmountFailed();

      const { unmount: unmountRestored } = open();
      expect(
        await screen.findByText('ログインの前に入力していた内容を戻しました'),
      ).toBeInTheDocument();
      await expectFilled();

      // もう一度切れても、同じ画面のままログインし直して投稿できれば、残した入力は消える
      const expiredAgain = hold(createReviewAction);
      await press(user, '投稿する');
      await expiredAgain.fail(EXPIRED);
      await closeLoginPrompt(user);
      expect(window.localStorage.length).toBeGreaterThan(0);
      await expectFilled();
      const retry = hold(createReviewAction);
      await press(user, '投稿する');
      await retry.succeed();
      expect(comments()).toEqual(['よかった', '人の感想']);
      expect(window.localStorage).toHaveLength(0);
      unmountRestored();
      open();
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );
});

describe('自分のレビューの編集と削除', () => {
  it('ログインする前に隠していても、自分のレビューは表示され、編集できる', async () => {
    localStorage.setItem(
      `hiddenReviews_${scenarioFixture.scenarioId}`,
      JSON.stringify([
        '01K0000000000000000000REV3',
        '01K0000000000000000000REV4',
      ]),
    );
    const { user } = open({ reviews: [others, own, older] });
    await waitFor(() => expect(comments()).toEqual(['人の感想', '前の感想']));
    await press(user, '自分のレビューを編集');
    await form('レビューを編集');
  });

  it(
    '編集と削除は自分のレビューだけにある',
    { meta: { criteria: ['scenarios.review.access.edit-entry-own-only'] } },
    () => {
      open({ reviews: [own, others] });
      for (const name of ['自分のレビューを編集', '自分のレビューを削除']) {
        const button = screen.getByRole('button', { name });
        expect(button.closest('article')).toHaveTextContent('前の感想');
      }
    },
  );

  it(
    '編集のフォームに今の内容が入り、保存すると応答を待たずに新しい内容になる',
    {
      meta: {
        criteria: [
          'scenarios.review.edit.prefilled',
          'scenarios.review.edit.saves',
          'scenarios.review.submit.no-double-submit#edit',
        ],
      },
    },
    async () => {
      const { user } = open({ reviews: [others, own], isPlayed: false });
      await press(user, '自分のレビューを編集');
      await form('レビューを編集');
      await waitFor(() => expect(star(3)).toBeChecked());
      expect(openComment()).toHaveValue('前の感想');
      expect(spoilerComment()).toHaveValue('前の結末');

      const response = hold(updateReviewAction);
      await press(user, '評価を外す');
      await user.clear(openComment());
      await user.click(openComment());
      await user.paste('直した感想');
      await user.dblClick(screen.getByRole('button', { name: '保存する' }));
      await closed();
      expect(updateReviewAction).toHaveBeenCalledExactlyOnceWith(
        { userReviewId: own.userReviewId },
        { rating: null, openComment: '直した感想', spoilerComment: '前の結末' },
      );
      expect(comments()).toEqual(['人の感想', '直した感想']);
      expect(count()).toBe('2件');
      expect(
        within(
          screen.getByRole('article', { name: 'わたしさんのレビュー' }),
        ).queryByRole('img'),
      ).toBeNull();
      await response.succeed();
      expect(refresh).toHaveBeenCalledOnce();
      expect(comments()).toEqual(['人の感想', '直した感想']);
    },
  );

  it(
    '編集の保存に失敗したか、応答を受け取れないと、前の内容に戻し、入力を保ったフォームで知らせる',
    {
      meta: {
        criteria: [
          'scenarios.review.error.save-failed-message',
          'scenarios.review.error.save-no-answer',
        ],
        commonEvidence: ['review-submit-edit-failed'],
      },
    },
    async () => {
      const { user } = open({ reviews: [own] });
      await press(user, '自分のレビューを編集');
      await form('レビューを編集');
      await user.clear(openComment());
      await user.click(openComment());
      await user.paste('直した感想');
      for (const [outcome, message] of [
        ['fail', SAVE_ERROR],
        ['disconnect', SAVE_UNKNOWN],
      ] as const) {
        const response = hold(updateReviewAction);
        await press(user, '保存する');
        await waitFor(() => expect(comments()).toEqual(['直した感想']));
        await response[outcome]();
        expect(await formAlert('レビューを編集')).toHaveTextContent(message);
        expect(openComment()).toHaveValue('直した感想');
        await waitFor(() => expect(comments()).toEqual(['前の感想']));
      }
    },
  );

  it(
    '投稿の応答が途切れても裏で送り直し、届いた応答のとおりに表示する。何度送っても同じ ID で送る',
    { meta: { criteria: ['scenarios.review.error.answer-lost#save'] } },
    async () => {
      const { user } = open({ isPlayed: true });
      await fill(user);
      const first = hold(createReviewAction);
      await press(user, '投稿する');
      await first.answerOnResend(err({ message: SAVE_ERROR }));
      await expectFilled();
      expect(await formAlert()).toHaveTextContent(SAVE_ERROR);

      const second = hold(createReviewAction);
      await press(user, '投稿する');
      await second.answerOnResend(ok(undefined));
      // フォームは送った時点で閉じる。裏の送り直しが済むまで待ってから、失敗を知らせないことを確かめる
      await waitFor(() => expect(createReviewAction).toHaveBeenCalledTimes(4));
      await closed();
      expect(screen.queryByText(/できませんでした/)).toBeNull();
      const ids = vi
        .mocked(createReviewAction)
        .mock.calls.map(([{ userReviewId }]) => userReviewId);
      expect(new Set(ids).size).toBe(1);
    },
  );

  it('ID がほかのレビューと重なったら、新しい ID で1回やり直し、何も知らせない', async () => {
    const { user } = open({ isPlayed: true });
    vi.mocked(createReviewAction)
      .mockResolvedValueOnce(err({ message: SAVE_ERROR, isIdTaken: true }))
      .mockResolvedValue(ok(undefined));
    await fill(user);
    await press(user, '投稿する');
    await closed();
    await waitFor(() => expect(createReviewAction).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(createReviewAction).mock.calls;
    expect(second?.[0].userReviewId).not.toBe(first?.[0].userReviewId);
    expect(second?.[1]).toEqual(first?.[1]);
    expect(screen.queryByText(/できませんでした/)).toBeNull();
  });

  const confirmDelete = async (user: User) => {
    await press(user, '自分のレビューを削除');
    return within(
      await screen.findByRole('alertdialog', {
        name: 'レビューを削除しますか？',
      }),
    );
  };

  it(
    '削除は確定するまで行わず、キャンセルするとそのまま残る',
    { meta: { criteria: ['scenarios.review.delete.confirm'] } },
    async () => {
      const { user } = open({ reviews: [own] });
      const dialog = await confirmDelete(user);
      await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
      await closed('alertdialog');
      expect(deleteReviewAction).not.toHaveBeenCalled();
      expect(comments()).toEqual(['前の感想']);
    },
  );

  it(
    '削除すると、応答を待たずに一覧と件数から消え、次のカードへフォーカスが移り、また書ける',
    {
      meta: {
        criteria: [
          'scenarios.review.delete.removes',
          'scenarios.review.delete.can-post-again',
          'scenarios.review.submit.no-double-submit#delete',
        ],
        commonEvidence: ['review-delete-pending'],
      },
    },
    async () => {
      const { user } = open({ reviews: [others, own, older] });
      const response = hold(deleteReviewAction);
      const dialog = await confirmDelete(user);
      await user.dblClick(dialog.getByRole('button', { name: '削除する' }));
      await closed('alertdialog');
      expect(comments()).toEqual(['人の感想', '古い感想']);
      expect(count()).toBe('2件');
      await waitFor(() =>
        expect(
          screen.getByRole('article', { name: 'もふもふさんのレビュー' }),
        ).toHaveFocus(),
      );
      await response.succeed();
      expect(refresh).toHaveBeenCalledOnce();
      expect(deleteReviewAction).toHaveBeenCalledExactlyOnceWith(
        { userReviewId: own.userReviewId },
        false,
      );
      expect(comments()).toEqual(['人の感想', '古い感想']);
      await press(user, 'レビューを書く');
      await form();
      expect(openComment()).toHaveValue('');
    },
  );

  it(
    '削除の応答が途切れたら送り直しと伝えて裏で送り、分からないままなら、次の削除も送り直しとして送る',
    { meta: { criteria: ['scenarios.review.error.answer-lost#delete'] } },
    async () => {
      const target = {
        userReviewId: '01K0000000000000000000REV3',
      };
      const pressDelete = async (user: User) => {
        const dialog = await confirmDelete(user);
        await user.click(dialog.getByRole('button', { name: '削除する' }));
      };
      const { user: another, unmount } = open({ reviews: [own] });
      const confirmed = hold(deleteReviewAction);
      await pressDelete(another);
      await confirmed.answerOnResend(ok(undefined));
      await waitFor(() => expect(deleteReviewAction).toHaveBeenCalledTimes(2));
      expect(comments()).toEqual([]);
      expect(screen.queryByText(/できませんでした/)).toBeNull();
      unmount();
      vi.mocked(deleteReviewAction).mockReset();

      const { user } = open({ reviews: [own] });
      const first = hold(deleteReviewAction);
      await pressDelete(user);
      await first.disconnect();
      await screen.findByText(/レビューを削除できたか確認できませんでした/);
      await waitFor(() => expect(comments()).toEqual(['前の感想']));
      expect(vi.mocked(deleteReviewAction).mock.calls).toEqual([
        [target, false],
        [target, true],
        [target, true],
      ]);

      const second = hold(deleteReviewAction);
      await pressDelete(user);
      await second.succeed();
      expect(deleteReviewAction).toHaveBeenLastCalledWith(target, true);
      expect(comments()).toEqual([]);
      expect(screen.queryByText(/できませんでした/)).toBeNull();
    },
  );

  it(
    '削除に失敗すると、元の位置と件数に戻し、画面の上部で知らせる',
    {
      meta: {
        criteria: [
          'scenarios.review.error.delete-failed',
          'scenarios.review.error.delete-no-answer',
        ],
        commonEvidence: ['review-delete-failed'],
      },
    },
    async () => {
      const { user } = open({ reviews: [others, own, older] });
      for (const [outcome, message] of [
        ['fail', 'レビューを削除できませんでした'],
        [
          'disconnect',
          'サーバーに接続できず、レビューを削除できたか確認できませんでした',
        ],
      ] as const) {
        const response = hold(deleteReviewAction);
        const dialog = await confirmDelete(user);
        await user.click(dialog.getByRole('button', { name: '削除する' }));
        await waitFor(() => expect(count()).toBe('2件'));
        await response[outcome]();
        const notice = await screen.findByText(message);
        expect(notice).toBeVisible();
        expect(notice.closest('[aria-live="polite"]')).not.toBeNull();
        await waitFor(() =>
          expect(comments()).toEqual(['人の感想', '前の感想', '古い感想']),
        );
        expect(count()).toBe('3件');
        expect(writeButton()).toBeNull();
      }
      // 別の画面で削除済みなら、取り直した一覧から消える
      expect(refresh).toHaveBeenCalledOnce();
    },
  );

  it(
    '削除のときに利用者を確認できない障害と未登録では、ログインの案内ではなく、理由を続けて知らせる',
    { meta: { commonEvidence: ['review-delete-viewer'] } },
    async () => {
      const { user } = open({ reviews: [own] });
      for (const failure of VIEWER_FAILURES) {
        const response = hold(deleteReviewAction);
        const dialog = await confirmDelete(user);
        await user.click(dialog.getByRole('button', { name: '削除する' }));
        await response.fail(failure);
        expect(
          await screen.findByText(
            `レビューを削除できませんでした。${failure.message}`,
          ),
        ).toBeVisible();
        expect(screen.queryByText(/ログインが切れた/)).toBeNull();
        await waitFor(() => expect(comments()).toEqual(['前の感想']));
      }
    },
  );

  it(
    '削除のときにログインが切れていたら、レビューを戻してログインの案内を開く',
    {
      meta: { criteria: ['common.login-expired.action-prompt#review-delete'] },
    },
    async () => {
      const { user } = open({ reviews: [own] });
      const response = hold(deleteReviewAction);
      const dialog = await confirmDelete(user);
      await user.click(dialog.getByRole('button', { name: '削除する' }));
      await response.fail(EXPIRED);
      expect(
        await screen.findByText(
          /ログインが切れたため、レビューを削除できませんでした。ログインしてから/,
        ),
      ).toBeVisible();
      expect(
        document.querySelector('[aria-live="polite"]'),
      ).toBeEmptyDOMElement();
      await waitFor(() => expect(comments()).toEqual(['前の感想']));
    },
  );

  it(
    '編集のときにログインが切れていたら、入力を残して案内を開き、ログインし直すと編集のフォームに戻って更新できる',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#review-edit',
          'common.login-expired.restore#review-edit',
          'common.login-expired.focus#review-edit',
          'common.login-expired.discard#review-edit',
        ],
      },
    },
    async () => {
      blurDisabledElements();
      const { user, unmount } = open({ reviews: [others, own] });
      await press(user, '自分のレビューを編集');
      await form('レビューを編集');
      await waitFor(() => expect(star(3)).toBeChecked());
      await user.clear(openComment());
      await user.click(openComment());
      await user.paste('よかった');
      await user.clear(spoilerComment());
      await user.click(spoilerComment());
      await user.paste('結末がよい');
      await user.click(star(4));
      const response = hold(updateReviewAction);
      await press(user, '保存する');
      await response.fail(EXPIRED);
      expect(
        await screen.findByText(
          'ログインが切れたため、レビューを保存できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
        ),
      ).toBeVisible();
      expect(
        document.querySelector('[aria-live="polite"]'),
      ).toBeEmptyDOMElement();
      await closeLoginPrompt(user);
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '保存する' })).toHaveFocus(),
      );
      await expectFilled('レビューを編集');
      unmount();

      const { unmount: unmountRestored } = open({ reviews: [others, own] });
      expect(
        await screen.findByText('ログインの前に入力していた内容を戻しました'),
      ).toBeInTheDocument();
      await expectFilled('レビューを編集');

      // もう一度切れても、同じ画面のままログインし直して更新できれば、残した入力は消える
      const expiredAgain = hold(updateReviewAction);
      await press(user, '保存する');
      await expiredAgain.fail(EXPIRED);
      await closeLoginPrompt(user);
      expect(window.localStorage.length).toBeGreaterThan(0);
      await expectFilled('レビューを編集');
      const retry = hold(updateReviewAction);
      await press(user, '保存する');
      await retry.succeed();
      expect(comments()).toEqual(['人の感想', 'よかった']);
      expect(window.localStorage).toHaveLength(0);
      expect(updateReviewAction).toHaveBeenCalledTimes(3);
      expect(updateReviewAction).toHaveBeenLastCalledWith(
        { userReviewId: own.userReviewId },
        WRITTEN,
      );
      expect(createReviewAction).not.toHaveBeenCalled();
      unmountRestored();
      open({ reviews: [others, own] });
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );
});

it(
  'フォームと確認のダイアログは名前を持ち、Escape で閉じて、開いたボタンへフォーカスを戻す',
  { meta: { criteria: ['scenarios.review.a11y.dialog'] } },
  async () => {
    const check = async (
      user: User,
      opener: string,
      role: 'dialog' | 'alertdialog',
      name: string,
    ) => {
      const button = await screen.findByRole('button', { name: opener });
      await user.click(button);
      const dialog = await screen.findByRole(role, { name });
      await waitFor(() => expect(dialog).toContainElement(focused()));
      for (let step = 0; step < 20; step += 1) {
        await user.tab();
        expect(dialog).toContainElement(focused());
      }
      await user.keyboard('{Escape}');
      await closed(role);
      await waitFor(() => expect(button).toHaveFocus());
    };
    const focused = () => {
      const element = document.activeElement;
      if (!(element instanceof HTMLElement))
        throw new Error('フォーカスがありません');
      return element;
    };

    const guest = open({ isLoggedIn: false });
    await check(guest.user, 'レビューを書く', 'dialog', 'ログイン / 新規登録');
    guest.unmount();

    const posted = open({ reviews: [own] });
    await check(
      posted.user,
      '自分のレビューを編集',
      'dialog',
      'レビューを編集',
    );
    await check(
      posted.user,
      '自分のレビューを削除',
      'alertdialog',
      'レビューを削除しますか？',
    );
    posted.unmount();

    const { user } = open({ isPlayed: false });
    await check(user, 'レビューを書く', 'dialog', 'レビューを書く');
    await press(user, 'レビューを書く');
    await form();
    await check(user, '投稿する', 'alertdialog', 'プレイ済みにしますか？');
  },
);
