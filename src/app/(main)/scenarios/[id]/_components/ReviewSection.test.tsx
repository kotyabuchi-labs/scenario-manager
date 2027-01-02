import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ReviewSection } from './ReviewSection';
import { reviewFixture, reviewPageOf } from './ScenarioDetailPanel/fixtures';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';

import type { ComponentProps } from 'react';
import type { ReviewPage, ReviewWithUser } from '../interface';

vi.mock('../actions');
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const createReview = (nickname: string, values: Partial<ReviewWithUser> = {}) =>
  ({
    ...reviewFixture,
    userReviewId: `review-${nickname}`,
    userId: `user-${nickname}`,
    openComment: `${nickname}の公開コメント`,
    spoilerComment: null,
    ...values,
    user: {
      ...reviewFixture.user,
      userId: `user-${nickname}`,
      nickname,
    },
  }) satisfies ReviewWithUser;

const aoi = createReview('あおい', { createdAt: '2026-06-03T12:00:00Z' });
const itsuki = createReview('いつき', { createdAt: '2026-06-02T12:00:00Z' });
const uta = createReview('うた', { createdAt: '2026-06-01T12:00:00Z' });

type OpenOptions = Partial<ComponentProps<typeof ReviewSection>> & {
  reviews?: ReviewWithUser[];
};
const open = ({ reviews = [aoi, itsuki, uta], ...props }: OpenOptions = {}) => {
  const user = userEvent.setup();
  const { unmount } = render(
    <ReviewSection
      headingId="reviews"
      scenarioId="scenario"
      firstPage={reviewPageOf(reviews)}
      scenarioName="海辺の町の怪奇譚"
      isPlayed={false}
      hasOwnReview={false}
      onMarkPlayed={() => {}}
      {...props}
    />,
    {
      wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
    },
  );
  return { user, unmount };
};

const fetchReviews = vi.fn<typeof fetch>();
/** 応答を返すまで、次の読み込みを終わらせない。 */
const holdLoad = () => {
  const response = Promise.withResolvers<Response>();
  fetchReviews.mockReturnValueOnce(response.promise);
  return {
    succeed: (page: ReviewPage) =>
      act(async () => response.resolve(Response.json(page))),
    fail: () =>
      act(async () => response.resolve(new Response(null, { status: 503 }))),
  };
};
const requestedParams = () =>
  Object.fromEntries(
    new URL(String(fetchReviews.mock.lastCall?.[0]), 'http://localhost')
      .searchParams,
  );
const manyReviews = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) =>
    createReview(`投稿者${from + index}`),
  );
const names = (from: number, to: number) =>
  manyReviews(from, to).map(({ user }) => user.nickname);

const cards = () => screen.queryAllByRole('article');
/** 並んでいるカードの投稿者名。非表示中のカードには名前のリンクが無い */
const authors = () =>
  cards().map(
    (card) => within(card).queryByRole('link')?.textContent ?? '非表示中',
  );
const cardOf = (nickname: string) => {
  const card = cards().find(
    (item) => within(item).queryByRole('link')?.textContent === nickname,
  );
  if (isNil(card)) throw new Error(`${nickname}のレビューがありません`);
  return within(card);
};
const hideButton = (nickname: string) =>
  screen.getByRole('button', { name: `${nickname}さんのレビューを非表示` });
const restoreButton = (nickname: string) =>
  screen.getByRole('button', { name: `${nickname}さんのレビューを再表示` });
const showHidden = () =>
  screen.getByRole('checkbox', { name: '非表示コメントを表示' });

beforeEach(() => {
  window.localStorage.clear();
  fetchReviews.mockReset();
  vi.spyOn(globalThis, 'fetch').mockImplementation(fetchReviews);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('レビューの一覧', () => {
  it(
    '見出しの横に、表示している数ではなく総件数を「N件」と出す',
    {
      meta: {
        criteria: [
          'scenarios.review.list.count',
          'scenarios.review.a11y.count-name',
        ],
      },
    },
    () => {
      open({ firstPage: reviewPageOf([aoi], { totalCount: 18 }) });

      const heading = screen.getByRole('heading', { level: 2 });
      expect(heading).toHaveTextContent(/^レビュー$/);
      const count = heading.nextElementSibling;
      expect(count).toHaveTextContent(/^18件$/);
      // 目で見る人には数字だけが見え、「件」は読み上げのためにある。
      expect(screen.getByText('件').closest('[aria-hidden]')).toBeNull();
    },
  );

  it(
    'カードに、投稿者のアイコンと詳細へのリンク、星の数、投稿した日付、公開コメントを出す',
    {
      meta: {
        criteria: [
          'users.url.site-links#review-author',
          'scenarios.review.list.card',
        ],
      },
    },
    () => {
      vi.useFakeTimers({
        now: new Date('2026-12-10T03:00:00Z'),
        toFake: ['Date'],
      });
      const full = createReview('あおい', {
        rating: 4,
        // 日本時間では翌日になる時刻
        createdAt: '2026-06-02T15:00:00Z',
      });
      const minimal = createReview('いつき', {
        rating: null,
        openComment: null,
        createdAt: '2025-01-02T03:00:00Z',
      });
      open({ reviews: [full, minimal] });

      for (const [{ user }, date] of [
        [full, '6月3日'],
        [minimal, '2025年1月2日'],
      ] as const) {
        const card = cardOf(user.nickname);
        expect(card.getByRole('link', { name: user.nickname })).toHaveAttribute(
          'href',
          `/users/@${user.userName}`,
        );
        expect(card.getByText(user.nickname.slice(0, 1))).toBeVisible();
        expect(card.getByText(date)).toBeVisible();
      }
      expect(cardOf('あおい').getByRole('img')).toHaveAccessibleName(
        '評価 4 / 5',
      );
      expect(cardOf('あおい').getByText('あおいの公開コメント')).toBeVisible();
      expect(cardOf('いつき').queryByRole('img')).toBeNull();
    },
  );

  it(
    '並び順の欄に名前があり、新着順で並ぶ',
    {
      meta: {
        criteria: [
          'scenarios.review.sort.default',
          'scenarios.review.a11y.sort-name',
        ],
      },
    },
    () => {
      open();

      expect(
        screen.getByRole('combobox', { name: 'コメントの並び順' }),
      ).toHaveTextContent('新着順');
      expect(authors()).toEqual(['あおい', 'いつき', 'うた']);
    },
  );

  it(
    'セッションに紐づいたレビューだけに、GM か PL を出す',
    { meta: { criteria: ['scenarios.review.list.role'] } },
    () => {
      open({
        reviews: [
          createReview('あおい', { sessionId: 'session', role: 'GM' }),
          createReview('いつき', { sessionId: 'session', role: 'PL' }),
          createReview('うた', { sessionId: null, role: null }),
        ],
      });

      expect(cardOf('あおい').getByText('GM')).toBeVisible();
      expect(cardOf('あおい').queryByText('PL')).toBeNull();
      expect(cardOf('いつき').getByText('PL')).toBeVisible();
      expect(cardOf('いつき').queryByText('GM')).toBeNull();
      expect(cardOf('うた').queryByText(/^(GM|PL)$/)).toBeNull();
    },
  );

  it(
    '星の評価を「評価 N / 5」と読み上げる',
    { meta: { criteria: ['scenarios.review.a11y.rating-name'] } },
    () => {
      open({
        reviews: [
          createReview('あおい', { rating: 4 }),
          createReview('いつき', { rating: 1 }),
          createReview('うた', { rating: null }),
        ],
      });

      expect(cardOf('あおい').getByRole('img')).toHaveAccessibleName(
        '評価 4 / 5',
      );
      expect(cardOf('いつき').getByRole('img')).toHaveAccessibleName(
        '評価 1 / 5',
      );
      expect(cardOf('うた').queryByRole('img')).toBeNull();
    },
  );
});

describe('続きの読み込みと並び替え', () => {
  const loadMore = () => screen.queryByRole('button', { name: 'もっと見る' });
  const pressLoadMore = async (user: ReturnType<typeof userEvent.setup>) => {
    const button = loadMore();
    if (isNil(button)) throw new Error('「もっと見る」がありません');
    await user.click(button);
  };
  const retryButton = () =>
    screen.getByRole('button', { name: 'もう一度読み込む' });
  const sortBy = async (
    user: ReturnType<typeof userEvent.setup>,
    name: string,
  ) => {
    await user.click(
      screen.getByRole('combobox', { name: 'コメントの並び順' }),
    );
    await user.click(await screen.findByRole('option', { name }));
  };
  const firstPage = reviewPageOf(manyReviews(1, 10), {
    totalCount: 13,
    hasMore: true,
  });

  it(
    '開くと、読み込み済みの先頭の10件を出し、続きを取りに行かない',
    { meta: { criteria: ['scenarios.review.list.first-page'] } },
    async () => {
      open({ firstPage });
      expect(authors()).toEqual(names(1, 10));
      expect(fetchReviews).not.toHaveBeenCalled();
    },
  );

  it(
    '「もっと見る」で最後のレビューの続きを下に足し、残りが無くなると消える',
    {
      meta: {
        criteria: [
          'scenarios.review.list.load-more',
          'scenarios.review.list.loading-more',
        ],
      },
    },
    async () => {
      const { user } = open({ firstPage });
      const response = holdLoad();
      await pressLoadMore(user);

      const button = screen.getByRole('button', { name: /読み込み中/ });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      await user.click(button);
      expect(fetchReviews).toHaveBeenCalledOnce();
      expect(requestedParams()).toEqual({
        sort: 'newest',
        afterId: 'review-投稿者10',
        afterCreatedAt: reviewFixture.createdAt,
        afterRating: '5',
      });

      await response.succeed(
        // 10件目は、読んでいる間に並びが変わってもう一度届いた
        reviewPageOf(manyReviews(10, 13), { totalCount: 13 }),
      );
      await waitFor(() => expect(authors()).toEqual(names(1, 13)));
      expect(loadMore()).toBeNull();
      expect(screen.queryByText('読み込み中…')).toBeNull();
    },
  );

  it(
    '並び順を選ぶと、読み込み中であることを出したあと、その順の先頭の10件に入れ替わる',
    {
      meta: {
        criteria: [
          'scenarios.review.sort.options',
          'scenarios.review.list.loading-more',
        ],
      },
    },
    async () => {
      const { user } = open({ firstPage });
      const list = cards()[0]?.parentElement;
      for (const [name, sort, from] of [
        ['高評価順', 'rating_high', 21],
        ['低評価順', 'rating_low', 41],
      ] as const) {
        const response = holdLoad();
        const before = authors();
        await sortBy(user, name);
        expect(requestedParams()).toEqual({ sort });
        expect(screen.getByRole('status')).toHaveTextContent('読み込み中…');
        expect(list).toHaveAttribute('aria-busy', 'true');
        expect(authors()).toEqual(before);
        expect(loadMore()).toBeNull();

        await response.succeed(
          reviewPageOf(manyReviews(from, from + 9), {
            totalCount: 13,
            hasMore: true,
          }),
        );
        await waitFor(() => expect(authors()).toEqual(names(from, from + 9)));
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
        expect(list).toHaveAttribute('aria-busy', 'false');
      }

      // 開いたあとに投稿されたレビューも出るように、新着順も取り直す
      const newest = holdLoad();
      await sortBy(user, '新着順');
      expect(requestedParams()).toEqual({ sort: 'newest' });
      await newest.succeed(reviewPageOf(manyReviews(0, 9), { totalCount: 14 }));
      await waitFor(() => expect(authors()).toEqual(names(0, 9)));
    },
  );

  const expectLoadError = async () => {
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/^レビューを読み込めませんでした$/);
    expect(retryButton()).toBeVisible();
    expect(screen.queryByText(/レビューがありません/)).toBeNull();
  };

  it(
    '続きか並び替えの読み込みに失敗しても、表示していたレビューを残し、もう一度読み込める',
    {
      meta: {
        criteria: ['scenarios.review.list.more-failed-named'],
        commonEvidence: ['scenario-review-load-more-failure'],
      },
    },
    async () => {
      const { user } = open({ firstPage });
      const failLoad = async (load: () => Promise<void>) => {
        const response = holdLoad();
        await load();
        await response.fail();
        await expectLoadError();
      };

      await failLoad(() => pressLoadMore(user));
      expect(authors()).toEqual(names(1, 10));
      const more = holdLoad();
      await user.click(retryButton());
      expect(screen.queryByRole('alert')).toBeNull();
      expect(requestedParams().afterId).toBe('review-投稿者10');
      await more.succeed(reviewPageOf(manyReviews(11, 13)));
      await waitFor(() => expect(authors()).toEqual(names(1, 13)));

      await failLoad(() => sortBy(user, '高評価順'));
      expect(authors()).toEqual(names(1, 13));
      const sorted = holdLoad();
      await user.click(retryButton());
      expect(requestedParams()).toEqual({ sort: 'rating_high' });
      await sorted.succeed(reviewPageOf(manyReviews(21, 23)));
      await waitFor(() => expect(authors()).toEqual(names(21, 23)));
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it(
    '読み込み直しにも失敗したときは、もう一度失敗を知らせ、続けて読み込み直せる',
    { meta: { commonEvidence: ['scenario-review-retry-failure'] } },
    async () => {
      const { user } = open({ firstPage });
      const first = holdLoad();
      await pressLoadMore(user);
      await first.fail();
      await expectLoadError();

      const second = holdLoad();
      await user.click(retryButton());
      expect(screen.queryByRole('alert')).toBeNull();
      await second.fail();
      await expectLoadError();
      expect(authors()).toEqual(names(1, 10));

      const third = holdLoad();
      await user.click(retryButton());
      await third.succeed(reviewPageOf(manyReviews(11, 13)));
      await waitFor(() => expect(authors()).toEqual(names(1, 13)));
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it(
    '読み込みのボタンを押したあとも、フォーカスを見失わない',
    { meta: { criteria: ['scenarios.review.list.load-focus'] } },
    async () => {
      const { user } = open({ firstPage });
      const failed = holdLoad();
      await pressLoadMore(user);
      expect(screen.getByRole('button', { name: /読み込み中/ })).toHaveFocus();
      await failed.fail();
      await expectLoadError();
      expect(retryButton()).toHaveFocus();

      const last = holdLoad();
      await user.click(retryButton());
      await last.succeed(reviewPageOf(manyReviews(11, 13)));
      await waitFor(() => expect(cards()[10]).toHaveFocus());

      const failedSort = holdLoad();
      await sortBy(user, '高評価順');
      await failedSort.fail();
      await expectLoadError();
      holdLoad();
      await user.click(retryButton());
      expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
    },
  );

  it(
    '0件のときは、まだ無いことと「レビューを書く」を出す',
    { meta: { criteria: ['scenarios.review.list.empty'] } },
    () => {
      open({ reviews: [] });
      expect(screen.getByText(/まだレビューがありません/)).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'レビューを書く' }),
      ).toBeVisible();
    },
  );

  it('0件のまま読み込み直しに失敗したときは、レビューが無いことを示さず、失敗を知らせる', async () => {
    const { user } = open({ reviews: [] });
    expect(screen.getByText(/レビューがありません/)).toBeVisible();
    const response = holdLoad();
    await sortBy(user, '高評価順');
    await response.fail();
    await expectLoadError();
  });

  it(
    '件数だけを確認できなかったときは、0件とせずにそのことを出し、レビューは並べる',
    { meta: { criteria: ['scenarios.review.error.count-load'] } },
    () => {
      open({ firstPage: { ...firstPage, totalCount: null } });
      expect(
        screen.getByText('レビューの件数を確認できませんでした'),
      ).toBeVisible();
      expect(screen.queryByText(/件$/)).toBeNull();
      expect(authors()).toEqual(names(1, 10));
      expect(loadMore()).toBeVisible();
    },
  );
});

describe('ネタバレ', () => {
  const secrets = [
    createReview('あおい', { spoilerComment: '犯人は灯台守' }),
    createReview('いつき', { spoilerComment: '町は夢の中' }),
    createReview('うた'),
  ];

  it(
    'ネタバレの感想があるレビューだけ、本文の代わりに隠していることを出す',
    { meta: { criteria: ['scenarios.review.spoiler.badge-hidden'] } },
    () => {
      open({ reviews: secrets });

      for (const nickname of ['あおい', 'いつき']) {
        const card = cardOf(nickname);
        expect(card.getByText('ネタバレ')).toBeVisible();
        expect(card.getByRole('button', { name: '表示する' })).toBeVisible();
        expect(card.getByText(`${nickname}の公開コメント`)).toBeVisible();
      }
      expect(screen.queryByText('犯人は灯台守')).toBeNull();
      expect(screen.queryByText('町は夢の中')).toBeNull();
      expect(cardOf('うた').queryByText('ネタバレ')).toBeNull();
      expect(
        cardOf('うた').queryByRole('button', { name: '表示する' }),
      ).toBeNull();
    },
  );

  it(
    '「表示する」を押したレビューの本文だけを出し、本文にフォーカスを移す',
    { meta: { criteria: ['scenarios.review.spoiler.reveal'] } },
    async () => {
      const { user } = open({ reviews: secrets });

      await user.click(
        cardOf('あおい').getByRole('button', { name: '表示する' }),
      );

      expect(cardOf('あおい').getByText('犯人は灯台守')).toHaveFocus();
      expect(cardOf('いつき').getByText('ネタバレ')).toBeVisible();
      expect(screen.queryByText('町は夢の中')).toBeNull();
    },
  );
});

describe('レビューの非表示', () => {
  it(
    '「非表示」と「再表示」は他の人のレビューだけにあり、投稿者の名前で区別できる',
    {
      meta: {
        criteria: [
          'scenarios.review.hide.button',
          'scenarios.review.a11y.hide-button-name',
        ],
      },
    },
    async () => {
      const { user } = open({ currentUserId: itsuki.userId });

      expect(hideButton('あおい')).toHaveTextContent(/^非表示$/);
      expect(hideButton('うた')).toHaveTextContent(/^非表示$/);
      expect(
        cardOf('いつき').queryByRole('button', { name: /表示$/ }),
      ).toBeNull();

      await user.click(hideButton('うた'));
      await user.click(showHidden());
      expect(restoreButton('うた')).toHaveTextContent(/^再表示$/);
    },
  );

  it(
    '「非表示」を押したレビューだけが一覧から消える',
    { meta: { criteria: ['scenarios.review.hide.removes'] } },
    async () => {
      const { user } = open();
      await user.click(hideButton('いつき'));
      expect(authors()).toEqual(['あおい', 'うた']);
    },
  );

  it(
    '「非表示」でカードが消えると、次のカードへ、無ければ節の見出しへフォーカスを移す',
    { meta: { criteria: ['scenarios.review.hide.focus-next'] } },
    async () => {
      const { user } = open({ reviews: [aoi, itsuki] });
      await user.click(hideButton('あおい'));
      expect(document.activeElement).toContainElement(cards()[0] ?? null);
      expect(authors()).toEqual(['いつき']);

      await user.click(hideButton('いつき'));
      expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
    },
  );

  it(
    'スイッチがオンの間だけ、投稿者名と本文を隠したカードで並べる',
    { meta: { criteria: ['scenarios.review.hide.show-hidden'] } },
    async () => {
      const { user } = open({
        reviews: [
          aoi,
          { ...itsuki, spoilerComment: '町は夢の中', rating: null },
          uta,
        ],
      });
      await user.click(hideButton('いつき'));
      expect(showHidden()).not.toBeChecked();

      await user.click(showHidden());
      expect(authors()).toEqual(['あおい', '非表示中', 'うた']);
      expect(cards()[1]).toHaveTextContent(
        /^再表示このコメントは非表示中です$/,
      );

      await user.click(showHidden());
      expect(authors()).toEqual(['あおい', 'うた']);
    },
  );

  it(
    '「再表示」で通常のカードに戻り、スイッチをオフにしても残る',
    { meta: { criteria: ['scenarios.review.hide.restore'] } },
    async () => {
      const { user } = open();
      await user.click(hideButton('いつき'));
      await user.click(showHidden());

      await user.click(restoreButton('いつき'));
      expect(cardOf('いつき').getByText('いつきの公開コメント')).toBeVisible();

      await user.click(showHidden());
      expect(authors()).toEqual(['あおい', 'いつき', 'うた']);
    },
  );

  it(
    '開き直しても、非表示にしたレビューは同じシナリオで非表示のまま',
    { meta: { criteria: ['scenarios.review.hide.persists-browser'] } },
    async () => {
      const { user, unmount } = open();
      await user.click(hideButton('いつき'));
      unmount();

      const reopened = open();
      expect(authors()).toEqual(['あおい', 'うた']);
      reopened.unmount();

      open({ scenarioId: 'other' });
      expect(authors()).toEqual(['あおい', 'いつき', 'うた']);
    },
  );
});
