import { waitForMockRetry } from '../../../../../.storybook/mocks/actionDelay';

import type {
  FeedbackCounts,
  FeedbackSearchResponse,
  FeedbackWithUser,
} from '../interface';

export const feedbackViewerId = '01HKEEPER00000000000000001';

export const exampleFeedback: FeedbackWithUser = {
  feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  title: 'ダークモードに対応してほしい',
  description:
    '夜間に開いたまま使うと画面がまぶしく感じます。セッション中にも使いやすい暗い配色があると助かります。',
  category: 'FEATURE',
  status: 'PLANNED',
  voteCount: 42,
  commentCount: 8,
  userId: 'user-minato',
  createdAt: '2026-11-18T02:00:00Z',
  updatedAt: '2026-11-18T02:00:00Z',
  hasVoted: false,
  user: { userId: 'user-minato', nickname: 'みなと', image: null },
  adminNote: null,
  appVersion: null,
  browserInfo: null,
  pageUrl: null,
  priority: null,
  resolvedAt: null,
  screenshotUrl: null,
  mergedIntoId: null,
};

export const authorFeedback: FeedbackWithUser = {
  ...exampleFeedback,
  feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
  title: 'スケジュールを15分単位で提出したい',
  description: '30分単位だと、21:15から参加できる卓で困ります。',
  status: 'NEW',
  createdAt: '2026-11-26T01:00:00Z',
  voteCount: 6,
  commentCount: 1,
  hasVoted: true,
  userId: feedbackViewerId,
  user: { userId: feedbackViewerId, nickname: 'GM太郎', image: null },
};

export const feedbackWithScreenshot: FeedbackWithUser = {
  ...exampleFeedback,
  feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
  title: 'プロフィールでアバターを変更できない',
  description: '画像を選んで保存しても、以前の画像のままです。',
  category: 'BUG',
  status: 'NEW',
  createdAt: '2025-11-27T01:00:00Z',
  voteCount: 3,
  commentCount: 0,
  userId: 'user-rin',
  user: { userId: 'user-rin', nickname: 'りん', image: null },
  screenshotUrl: '/storybook/scenario-umibe.jpg',
};

const feedbacks: FeedbackWithUser[] = [
  exampleFeedback,
  {
    ...exampleFeedback,
    feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
    title: 'シナリオ検索のタグが正しく絞り込まれない',
    description: 'タグを二つ選んでも、片方だけのシナリオも表示されます。',
    category: 'BUG',
    status: 'IN_PROGRESS',
    createdAt: '2026-11-22T06:00:00Z',
    voteCount: 17,
    commentCount: 4,
    hasVoted: true,
    userId: 'user-yuzu',
    user: { userId: 'user-yuzu', nickname: 'ゆず', image: null },
  },
  {
    ...exampleFeedback,
    feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
    title: '募集一覧で残りの席数を見つけやすくしたい',
    description:
      '空いている募集を探すので、カードの上の方に表示してほしいです。',
    category: 'UI_UX',
    status: 'TRIAGED',
    createdAt: '2026-11-24T01:00:00Z',
    voteCount: 11,
    commentCount: 2,
    userId: 'user-shiori',
    user: { userId: 'user-shiori', nickname: 'しおり', image: null },
  },
  authorFeedback,
  feedbackWithScreenshot,
  {
    ...exampleFeedback,
    feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FB0',
    title: '公開プロフィールに対応システムを表示したい',
    description: '遊べるゲームシステムをプロフィールから見られると助かります。',
    category: 'OTHER',
    status: 'DONE',
    voteCount: 2,
    commentCount: 0,
  },
];

export const feedbackCounts: FeedbackCounts = {
  byCategory: { BUG: 2, FEATURE: 2, UI_UX: 1, OTHER: 1 },
  byStatus: {
    NEW: 2,
    TRIAGED: 1,
    PLANNED: 1,
    IN_PROGRESS: 1,
    DONE: 1,
    WONT_FIX: 0,
    DUPLICATE: 0,
  },
  total: feedbacks.length,
};

const searchFeedbacks = (
  source: FeedbackWithUser[],
  input: Parameters<typeof fetch>[0],
) => {
  const { searchParams } = new URL(String(input), 'http://storybook.local');
  const category = searchParams.get('category');
  const q = (searchParams.get('q') ?? '').toLowerCase();
  const statuses = searchParams.get('statuses')?.split(',');
  const mine = searchParams.get('mine') === 'true';
  const sort = searchParams.get('sort');
  const offset = Number(searchParams.get('offset') ?? 0);
  const limit = Number(searchParams.get('limit') ?? 20);
  const filtered = source.filter(
    (feedback) =>
      (!category || feedback.category === category) &&
      (!statuses || statuses.includes(feedback.status)) &&
      (!mine || feedback.userId === feedbackViewerId) &&
      `${feedback.title} ${feedback.description}`.toLowerCase().includes(q),
  );

  filtered.sort((left, right) => {
    if (sort === 'newest') return right.createdAt.localeCompare(left.createdAt);
    if (sort === 'comments') return right.commentCount - left.commentCount;
    return right.voteCount - left.voteCount;
  });

  return Response.json({
    feedbacks: filtered.slice(offset, offset + limit),
    totalCount: filtered.length,
    userId: feedbackViewerId,
  } satisfies FeedbackSearchResponse);
};

/** Story 内でも検索条件・URL の並び順・ページ送りを使う。 */
export const fetchStoryFeedbacks: typeof fetch = async (input) =>
  searchFeedbacks(feedbacks, input);

/** 1ページに収まらない一覧。続きの読み込みを Story で確かめる。 */
const manyFeedbacks: FeedbackWithUser[] = [
  ...feedbacks,
  ...Array.from({ length: 20 }, (_, index) => {
    const serial = String(index + 1).padStart(2, '0');
    return {
      ...exampleFeedback,
      feedbackId: `01ARZ3NDEKTSV4RRFFQ69G6F${serial}`,
      title: `追加のフィードバック ${serial}`,
      description: '続きの読み込みで表示する投稿です。',
      status: 'NEW' as const,
      voteCount: 0,
      commentCount: 0,
    };
  }),
];

let hasFailedOnce = false;
let hasRecovered = false;

/** 再試行の Story ごとに、最初の取得を失敗させ直す。 */
export const resetFeedbacksFailingOnce = () => {
  hasFailedOnce = false;
  hasRecovered = false;
};

/** 最初の取得だけ失敗し、再試行すると少し待ってから1ページに収まらない一覧を返す。 */
export const fetchFeedbacksFailingOnce: typeof fetch = async (input) => {
  if (!hasFailedOnce) {
    hasFailedOnce = true;
    return new Response(null, { status: 500 });
  }
  if (!hasRecovered) {
    await waitForMockRetry();
    hasRecovered = true;
  }
  return searchFeedbacks(manyFeedbacks, input);
};
