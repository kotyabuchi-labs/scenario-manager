import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ReviewSection } from './ReviewSection';
import { reviewFixture } from './ScenarioDetailPanel/fixtures';

import type { ComponentProps } from 'react';
import type { ReviewWithUser } from '../interface';

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const createReview = (
  nickname: string,
  values: Partial<ReviewWithUser> = {},
): ReviewWithUser => ({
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
});

const aoi = createReview('あおい', { createdAt: '2026-06-03T12:00:00Z' });
const itsuki = createReview('いつき', { createdAt: '2026-06-02T12:00:00Z' });
const uta = createReview('うた', { createdAt: '2026-06-01T12:00:00Z' });

const open = (props: Partial<ComponentProps<typeof ReviewSection>> = {}) => {
  const user = userEvent.setup();
  const reviews = props.reviews ?? [aoi, itsuki, uta];
  const { unmount } = render(
    <ReviewSection
      headingId="reviews"
      scenarioId="scenario"
      totalCount={reviews.length}
      isPlayed={false}
      {...props}
      reviews={reviews}
    />,
  );
  return { user, unmount };
};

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

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.useRealTimers());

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
      open({ totalCount: 18 });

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
    { meta: { criteria: ['scenarios.review.list.card'] } },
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
          `/users/${user.userId}`,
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
      open({ reviews: [uta, aoi, itsuki] });

      expect(
        screen.getByRole('combobox', { name: 'コメントの並び順' }),
      ).toHaveTextContent('新着順');
      expect(authors()).toEqual(['あおい', 'いつき', 'うた']);
    },
  );

  it('セッションに紐づいたレビューだけに、GM か PL を出す', () => {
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
  });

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

describe('ネタバレ', () => {
  const secrets = [
    createReview('あおい', { spoilerComment: '犯人は灯台守' }),
    createReview('いつき', { spoilerComment: '町は夢の中' }),
    createReview('うた'),
  ];

  it(
    'ネタバレの感想があるレビューだけ、本文の代わりに隠していることを出す',
    { meta: { criteria: ['scenarios.review.spoiler.hidden'] } },
    () => {
      open({ reviews: secrets });

      for (const nickname of ['あおい', 'いつき']) {
        const card = cardOf(nickname);
        expect(card.getByText('ネタバレを含むため隠しています')).toBeVisible();
        expect(card.getByRole('button', { name: '表示する' })).toBeVisible();
        expect(card.getByText(`${nickname}の公開コメント`)).toBeVisible();
      }
      expect(screen.queryByText('犯人は灯台守')).toBeNull();
      expect(screen.queryByText('町は夢の中')).toBeNull();
      expect(
        cardOf('うた').queryByText('ネタバレを含むため隠しています'),
      ).toBeNull();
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
      expect(
        cardOf('いつき').getByText('ネタバレを含むため隠しています'),
      ).toBeVisible();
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
