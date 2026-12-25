import { screen, userEvent, within } from 'storybook/test';

import { mockScenarioReviews } from '../../../../../../.storybook/mocks/scenarioReviews';
import { REVIEW_PAGE_SIZE } from '../interface';
import { ReviewSection } from './ReviewSection';
import { reviewFixtures, reviewPageOf } from './ScenarioDetailPanel/fixtures';

import type { Meta, StoryObj } from '@storybook/react';

const hiddenScenarioId = 'review-section-story-hidden';
const hiddenStorageKey = `hiddenReviews_${hiddenScenarioId}`;
const [review] = reviewFixtures;

if (!review) {
  throw new Error('レビューの例が必要です');
}

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ReviewSection',
  component: ReviewSection,
  parameters: {
    layout: 'padded',
  },
  args: {
    headingId: 'review-section-story-heading',
    firstPage: reviewPageOf(reviewFixtures),
    scenarioId: 'review-section-story',
    isPlayed: true,
  },
  beforeEach: () => mockScenarioReviews(reviewFixtures),
  render: (args, { id }) => {
    const headingId = `${args.headingId}-${id}`;
    return (
      <section aria-labelledby={headingId}>
        <ReviewSection {...args} headingId={headingId} />
      </section>
    );
  },
} satisfies Meta<typeof ReviewSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const EmptyNotPlayed: Story = {
  name: 'レビューなし（未プレイ）',
  args: { firstPage: reviewPageOf([]), isPlayed: false },
};

export const EmptyPlayed: Story = {
  name: 'レビューなし（プレイ済み）',
  args: { firstPage: reviewPageOf([]) },
};

export const WithoutRole: Story = {
  name: '役割なし',
  args: {
    firstPage: reviewPageOf([{ ...review, sessionId: null, role: null }]),
  },
};

export const LongComment: Story = {
  name: '長文',
  args: {
    firstPage: reviewPageOf([
      {
        ...review,
        user: { ...review.user, image: null },
        openComment: [
          '登場人物との会話から手がかりを集めていく過程が楽しかったです。探索する順番を自由に決められたので、同じ場所にたどり着くまでの経緯にも卓ごとの違いが出そうです。',
          '途中でプレイヤー同士の意見が分かれましたが、相談する時間を取ったことで、全員が自分の探索者らしい選択をできました。プレイ後の感想戦でも、それぞれの視点から見えていた伏線を振り返りました。',
          '次に遊ぶときは、今回あまり訪れなかった場所もじっくり探索してみたいです。準備に時間をかけたくない日にも、配布資料を順に確認すれば始めやすいと思います。',
        ].join('\n\n'),
      },
    ]),
  },
};

export const Hidden: Story = {
  name: '非表示中',
  args: {
    firstPage: reviewPageOf([review]),
    scenarioId: hiddenScenarioId,
  },
  beforeEach: () => {
    localStorage.removeItem(hiddenStorageKey);
    return () => localStorage.removeItem(hiddenStorageKey);
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', {
        name: `${review.user.nickname}さんのレビューを非表示`,
      }),
    );
    await userEvent.click(
      canvas.getByText('非表示コメントを表示', { exact: true }),
    );
  },
};

export const WithOwnReview: Story = {
  name: '自分のレビュー',
  args: { currentUserId: review.userId },
};

export const NoRatings: Story = {
  name: '評価なし',
  args: { firstPage: reviewPageOf([{ ...review, rating: null }]) },
};

/** 「もっと見る」で読み切れる、2ページ分のレビュー */
const manyReviews = Array.from({ length: 18 }, (_, index) => ({
  ...review,
  userReviewId: `many-${String(index).padStart(2, '0')}`,
  rating: index % 6 === 5 ? null : 5 - (index % 5),
  openComment: `${index + 1}件目の感想です。`,
  createdAt: new Date(Date.UTC(2026, 5, 30 - index)).toISOString(),
}));
const firstPage = reviewPageOf(manyReviews.slice(0, REVIEW_PAGE_SIZE), {
  totalCount: manyReviews.length,
  hasMore: true,
});

const clickLoadMore: Story['play'] = async ({ canvasElement }) => {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: 'もっと見る' }),
  );
};

const selectHighestFirst: Story['play'] = async ({ canvasElement }) => {
  await userEvent.click(
    within(canvasElement).getByRole('combobox', { name: 'コメントの並び順' }),
  );
  await userEvent.click(
    await screen.findByRole('option', { name: '高評価順' }),
  );
};

export const WithLoadMore: Story = {
  name: 'もっと見る',
  args: { firstPage },
  beforeEach: () => mockScenarioReviews(manyReviews),
};

export const LoadingMore: Story = {
  name: '続きを読み込み中',
  args: { firstPage },
  beforeEach: () => mockScenarioReviews(manyReviews, { mode: 'pending' }),
  play: clickLoadMore,
};

/** 「もう一度読み込む」を押すと、続きを読み込める。 */
export const LoadMoreFailed: Story = {
  name: '続きの読み込みに失敗',
  args: { firstPage },
  beforeEach: () => mockScenarioReviews(manyReviews, { mode: 'failedOnce' }),
  play: clickLoadMore,
};

export const Sorting: Story = {
  name: '並び替え中',
  args: { firstPage },
  beforeEach: () => mockScenarioReviews(manyReviews, { mode: 'pending' }),
  play: selectHighestFirst,
};

export const CountUnavailable: Story = {
  name: '件数の取得に失敗',
  args: { firstPage: { ...firstPage, totalCount: null } },
  beforeEach: () => mockScenarioReviews(manyReviews),
};
