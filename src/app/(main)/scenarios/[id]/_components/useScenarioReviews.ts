import { useOptimistic, useState } from 'react';
import {
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { isNil, isNotNil, uniqBy } from 'ramda';

import { applyReviewChange, type ReviewChange } from '../reviewChange';
import { reviewListQueryOptions, reviewListsKey } from '../reviewQueries';

import type { ReviewPage, ReviewSortOption } from '../interface';

/**
 * 選んだ並び順のレビューと、続きの読み込みを扱う。
 * 並び順を変えて読み込んでいる間と失敗したときは、直前に表示していたレビューを残す。
 */
export const useScenarioReviews = (
  scenarioId: string,
  firstPage: ReviewPage | null,
) => {
  const queryClient = useQueryClient();
  /** 保存を待つ間だけ、表示に重ねる操作 */
  const [pendingChange, setPendingChange] = useOptimistic<ReviewChange | null>(
    null,
  );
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

  /** 保存できた操作を、読み込んだレビューに反映する。 */
  const saveChange = (change: ReviewChange) => {
    const queryKey = reviewListsKey(scenarioId);
    setPages((current) => applyReviewChange(current, change));
    queryClient.setQueriesData<InfiniteData<ReviewPage>>(
      { queryKey },
      (current) =>
        isNil(current)
          ? undefined
          : { ...current, pages: applyReviewChange(current.pages, change) },
    );
    // 投稿したレビューが先頭に来る並び順にする。
    if (change.type === 'create') {
      setSelectedSort((current) => (isNil(current) ? null : 'newest'));
    }
    // 読み込みの途中の結果は、いまの操作を含まないことがあるので読み直す。
    // 評価が変わったレビューの評価順での位置も、画面では決められないので読み直す。
    void queryClient.invalidateQueries({
      queryKey,
      predicate: ({ queryKey: [...key], state }) =>
        state.fetchStatus === 'fetching' ||
        (change.type !== 'delete' && key.at(-1) !== 'newest'),
    });
  };

  const displayedPages = isNil(pendingChange)
    ? pages
    : applyReviewChange(pages, pendingChange);

  return {
    sort,
    selectSort: (next: ReviewSortOption) => setSelectedSort(next),
    // 読んでいる間に評価が変わったレビューは、続きにもう一度現れることがある。
    reviews: uniqBy(
      ({ userReviewId }) => userReviewId,
      displayedPages.flatMap(({ reviews }) => reviews),
    ),
    totalCount:
      displayedPages.map(({ totalCount }) => totalCount).findLast(isNotNil) ??
      null,
    pendingChange,
    previewChange: (change: ReviewChange) => setPendingChange(change),
    saveChange,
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
