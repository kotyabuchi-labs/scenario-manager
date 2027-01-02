import { mocked, screen, userEvent, within } from 'storybook/test';

import { pageStoryUser } from '../../../../../../.storybook/components/PageStoryFrame';
import { mockScenarioReviews } from '../../../../../../.storybook/mocks/scenarioReviews';
import { createReviewAction, deleteReviewAction } from '../actions';
import { REVIEW_PAGE_SIZE } from '../interface';
import {
  REVIEW_DELETE_ERROR_MESSAGE,
  REVIEW_SAVE_ERROR_MESSAGE,
} from '../messages';
import { ReviewSection } from './ReviewSection';
import { reviewFixtures, reviewPageOf } from './ScenarioDetailPanel/fixtures';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { AuthProvider } from '@/context';
import { err } from '@/types/result';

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
    scenarioId: '01K0000000000000000000SCN3',
    scenarioName: '海辺の町の怪奇譚',
    currentUserId: pageStoryUser.userId,
    isPlayed: true,
    hasOwnReview: false,
    onMarkPlayed: () => {},
  },
  decorators: [
    (Story) => (
      <JotaiProvider>
        <AuthProvider initialUser={pageStoryUser}>
          <SystemMessage />
          <AuthPromptProvider>
            <Story />
          </AuthPromptProvider>
        </AuthProvider>
      </JotaiProvider>
    ),
  ],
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

export const Empty: Story = {
  name: 'レビューなし',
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
  args: { currentUserId: review.userId, hasOwnReview: true },
};

export const WithOwnReviewMobile: Story = {
  ...WithOwnReview,
  name: '自分のレビュー（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/** 投稿すると、応答を待たずに一覧の先頭に出る。 */
export const Post: Story = {
  name: '投稿',
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'レビューを書く' }),
    );
    // 星は押した次の描画でフォーカスを取り、書いている途中だと残りが欄に入らないので、先に書く。
    await userEvent.type(
      await screen.findByRole('textbox', { name: /公開コメント/ }),
      '余韻の残る終わり方でした。',
    );
    await userEvent.click(screen.getByRole('radio', { name: '星4つ' }));
    await userEvent.click(screen.getByRole('button', { name: '投稿する' }));
  },
};

export const PostNotPlayed: Story = {
  ...Post,
  name: '未プレイで投稿',
  args: { isPlayed: false },
};

/** 送信に1度失敗し、入力を保ったフォームに戻る。もう一度投稿すると成功する。 */
export const PostFailed: Story = {
  ...Post,
  name: '投稿に失敗',
  beforeEach: () => {
    mocked(createReviewAction).mockResolvedValueOnce(
      err({ message: REVIEW_SAVE_ERROR_MESSAGE }),
    );
  },
};

/** 書いた内容を残したフォームの上に、ログインの案内が開く。 */
export const PostLoginExpired: Story = {
  ...Post,
  name: 'ログイン切れで投稿',
  beforeEach: () => {
    mocked(createReviewAction).mockResolvedValueOnce(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
  },
};

export const PostLoginExpiredMobile: Story = {
  ...PostLoginExpired,
  name: 'ログイン切れで投稿（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/** 消したレビューが元の位置に戻る。 */
export const DeleteFailed: Story = {
  ...WithOwnReview,
  name: '削除に失敗',
  beforeEach: () => {
    mocked(deleteReviewAction).mockResolvedValueOnce(
      err({ message: REVIEW_DELETE_ERROR_MESSAGE }),
    );
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', {
        name: '自分のレビューを削除',
      }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: '削除する' }),
    );
  },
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
