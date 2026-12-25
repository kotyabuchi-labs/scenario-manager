import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { isNil, isNotNil, uniqBy } from 'ramda';

import { reviewListQueryOptions } from '../reviewQueries';

import type { ReviewPage, ReviewSortOption } from '../interface';

/**
 * 選んだ並び順のレビューと、続きの読み込みを扱う。
 * 並び順を変えて読み込んでいる間と失敗したときは、直前に表示していたレビューを残す。
 */
export const useScenarioReviews = (
  scenarioId: string,
  firstPage: ReviewPage | null,
) => {
  /** 並び順を選び直すまでは null */
  const [selectedSort, setSelectedSort] = useState<ReviewSortOption | null>(
    null,
  );
  const sort = selectedSort ?? 'newest';
  const {
    data,
    hasNextPage,
    isPending,
    isFetching,
    isFetchingNextPage,
    isError,
    isFetchNextPageError,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    ...reviewListQueryOptions(scenarioId, sort),
    // 開いたときの1ページ目は、ページの表示データで受け取っている。選び直したときは取り直す。
    ...(isNil(selectedSort) && !isNil(firstPage)
      ? { initialData: { pages: [firstPage], pageParams: [null] } }
      : {}),
    // 1ページ目を読み込めなかったときは、節ごと失敗の表示にするので読み込まない。
    enabled: !isNil(firstPage),
  });
  const [pages, setPages] = useState(isNil(firstPage) ? [] : [firstPage]);
  if (!isNil(data) && data.pages !== pages) {
    setPages(data.pages);
  }

  return {
    sort,
    selectSort: (next: ReviewSortOption) => setSelectedSort(next),
    // 読んでいる間に評価が変わったレビューは、続きにもう一度現れることがある。
    reviews: uniqBy(
      ({ userReviewId }) => userReviewId,
      pages.flatMap(({ reviews }) => reviews),
    ),
    totalCount:
      pages.map(({ totalCount }) => totalCount).findLast(isNotNil) ?? null,
    hasMore: hasNextPage,
    isReloading: isPending,
    isLoadingMore: isFetchingNextPage,
    hasLoadError: isError && !isFetching,
    loadMore: () => void fetchNextPage({ cancelRefetch: false }),
    retry: () =>
      void (isFetchNextPageError
        ? fetchNextPage({ cancelRefetch: false })
        : refetch({ cancelRefetch: false })),
  };
};
