import { infiniteQueryOptions, keepPreviousData } from '@tanstack/react-query';

import {
  buildFeedbackSearchUrl,
  FEEDBACK_PAGE_SIZE,
} from './feedbackSearchUrl';

import type { FeedbackSearchResponse } from './interface';

export const feedbackListKey = ['feedback', 'search'] as const;

/** 閲覧者と検索条件ごとに、取得したページを保持する。 */
export const feedbackListQueryOptions = (
  viewerId: string | null,
  params: Parameters<typeof buildFeedbackSearchUrl>[0],
  fetcher: typeof fetch = fetch,
) =>
  infiniteQueryOptions({
    queryKey: [...feedbackListKey, viewerId, buildFeedbackSearchUrl(params, 0)],
    queryFn: async ({ pageParam, signal }): Promise<FeedbackSearchResponse> => {
      const response = await fetcher(
        buildFeedbackSearchUrl(params, pageParam),
        {
          signal,
          cache: 'no-store',
        },
      );
      if (!response.ok) {
        throw new Error(
          `フィードバックを取得できませんでした (${response.status})`,
        );
      }
      return response.json();
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages, lastOffset) => {
      const loadedCount = pages.reduce(
        (count, page) => count + page.feedbacks.length,
        0,
      );
      return lastPage.feedbacks.length > 0 && loadedCount < lastPage.totalCount
        ? lastOffset + FEEDBACK_PAGE_SIZE
        : undefined;
    },
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === viewerId
        ? keepPreviousData(previous)
        : undefined,
  });
