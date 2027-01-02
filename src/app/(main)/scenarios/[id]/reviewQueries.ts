import { infiniteQueryOptions } from '@tanstack/react-query';
import { isNil } from 'ramda';

import type { ReviewCursor, ReviewPage, ReviewSortOption } from './interface';

/** 並び順と、続きを読むときの位置から、レビューを取得する URL を作る。 */
export const buildReviewsUrl = (
  scenarioId: string,
  sort: ReviewSortOption,
  cursor: ReviewCursor | null,
) => {
  const params = new URLSearchParams({ sort });
  if (!isNil(cursor)) {
    params.set('afterId', cursor.userReviewId);
    params.set('afterCreatedAt', cursor.createdAt);
    if (!isNil(cursor.rating)) {
      params.set('afterRating', String(cursor.rating));
    }
  }
  return `/api/scenarios/${scenarioId}/reviews?${params}`;
};

/** 並び順を問わず、シナリオのレビューの一覧すべてを指す。 */
export const reviewListsKey = (scenarioId: string) => [
  'scenarios',
  scenarioId,
  'reviews',
];

/** シナリオと並び順ごとに、読み込んだページを保持する。 */
export const reviewListQueryOptions = (
  scenarioId: string,
  sort: ReviewSortOption,
) =>
  infiniteQueryOptions({
    queryKey: [...reviewListsKey(scenarioId), sort],
    queryFn: async ({ pageParam, signal }): Promise<ReviewPage> => {
      // biome-ignore lint/plugin: まだ Hono に移していない API（ほかの route.ts とまとめて移す）
      const response = await fetch(
        buildReviewsUrl(scenarioId, sort, pageParam),
        { signal, cache: 'no-store' },
      );
      if (!response.ok) {
        throw new Error(`レビューを取得できませんでした (${response.status})`);
      }
      return response.json();
    },
    initialPageParam: null as ReviewCursor | null,
    getNextPageParam: ({ reviews, hasMore }) =>
      hasMore ? reviews.at(-1) : undefined,
    // 並び順を選び直したときと画面を開き直したときは、先頭の1ページから始める。
    gcTime: 0,
    // オフラインでも待たせず、読み込めなかったことを出す。
    networkMode: 'always',
  });
