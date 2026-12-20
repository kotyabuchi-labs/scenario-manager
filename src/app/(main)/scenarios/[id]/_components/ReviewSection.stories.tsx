import { userEvent, within } from 'storybook/test';

import { ReviewSection } from './ReviewSection';
import { reviewFixtures } from './ScenarioDetailPanel/fixtures';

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
    reviews: reviewFixtures,
    totalCount: reviewFixtures.length,
    scenarioId: 'review-section-story',
    isPlayed: true,
  },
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
  args: { reviews: [], totalCount: 0, isPlayed: false },
};

export const EmptyPlayed: Story = {
  name: 'レビューなし（プレイ済み）',
  args: { reviews: [], totalCount: 0 },
};

export const WithoutRole: Story = {
  name: '役割なし',
  args: {
    reviews: [{ ...review, sessionId: null, role: null }],
    totalCount: 1,
  },
};

export const LongComment: Story = {
  name: '長文',
  args: {
    reviews: [
      {
        ...review,
        user: { ...review.user, image: null },
        openComment: [
          '登場人物との会話から手がかりを集めていく過程が楽しかったです。探索する順番を自由に決められたので、同じ場所にたどり着くまでの経緯にも卓ごとの違いが出そうです。',
          '途中でプレイヤー同士の意見が分かれましたが、相談する時間を取ったことで、全員が自分の探索者らしい選択をできました。プレイ後の感想戦でも、それぞれの視点から見えていた伏線を振り返りました。',
          '次に遊ぶときは、今回あまり訪れなかった場所もじっくり探索してみたいです。準備に時間をかけたくない日にも、配布資料を順に確認すれば始めやすいと思います。',
        ].join('\n\n'),
      },
    ],
    totalCount: 1,
  },
};

export const Hidden: Story = {
  name: '非表示中',
  args: {
    reviews: [review],
    totalCount: 1,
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
  args: { reviews: [{ ...review, rating: null }], totalCount: 1 },
};

export const WithLoadMore: Story = {
  name: 'もっと見る',
  args: { totalCount: 18 },
};
