import { useMemo } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useQueryStates } from 'nuqs';
import { isNil } from 'ramda';

import {
  buildApiQueryString,
  publicListQueryOptions,
  SessionListRequestError,
} from '../../../sessions/listQueries';
import {
  publicSearchParamsParsers,
  serializePublicSearchParams,
} from '../../../sessions/searchParams';
import { DEFAULT_SEARCH_FORM_VALUES } from '../RecruitmentFilters/schema';

import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { useSearchQueryLengthError } from '@/hooks/useSearchQueryLengthError';
import { getRetryState } from '@/lib/queryRetry';
import { isSearchQueryTooLong } from '@/lib/searchQueryLength';

import type { PublicSortOption } from '../../../sessions/interface';
import type { SearchFormValues } from '../RecruitmentFilters';

/** URL の検索条件と、募集一覧の取得・ページ送りを管理する。 */
export const useRecruitmentBrowse = (
  viewerId?: string | null,
  fetcher?: typeof fetch,
) => {
  const pathname = usePathname();
  const { isDetailOpen, isListVisible, isWide } = useTwoPaneState();
  const selectedSessionId = isDetailOpen ? pathname?.split('/')[2] : undefined;
  const queryClient = useQueryClient();
  const [queryParams, setQueryParams] = useQueryStates(
    publicSearchParamsParsers,
    {
      history: 'push',
      scroll: false,
      shallow: true,
    },
  );
  // ログインした人の一覧の URL を未ログインで開いたときは、欄を出さない条件を外して見せる
  const following = !isNil(viewerId) && queryParams.following;
  const values = {
    systems: queryParams.systems,
    phases: queryParams.phases,
    dateFrom: queryParams.dateFrom ?? '',
    dateTo: queryParams.dateTo ?? '',
    following,
    q: queryParams.q,
  };
  const query = buildApiQueryString(
    { ...queryParams, following },
    queryParams.publicSort,
  );
  const { queryLengthErrorId, reportQueryLengthResult, clearQueryLengthError } =
    useSearchQueryLengthError(query);
  const {
    data,
    isPending,
    isFetching,
    isFetchingNextPage,
    isError,
    error,
    hasNextPage,
    fetchNextPage,
    refetch,
    isPlaceholderData,
    errorUpdateCount,
  } = useInfiniteQuery({
    ...publicListQueryOptions(viewerId ?? null, query, fetcher),
    enabled: isListVisible,
  });
  // 同じ条件で取り直しても必ず断られるので、障害とは分けて条件の見直しを案内する
  const isInvalidSearch =
    error instanceof SessionListRequestError && error.status === 400;
  const sessions = useMemo(
    () => data?.pages.flatMap((page) => page.sessions) ?? [],
    [data],
  );
  // 取得できていない間は undefined にし、該当なしの 0 件と区別する
  const totalCount = data?.pages.at(-1)?.totalCount;
  // 件数は最初のページだけが持つ
  const undatedCount = data?.pages[0]?.undatedCount;
  const retry = () => void refetch({ cancelRefetch: false });
  const loadMore = () => void fetchNextPage({ cancelRefetch: false });

  const prefetchSearch = (next: typeof queryParams) => {
    const nextQuery = buildApiQueryString(next, next.publicSort);
    // 日本語を含む一覧の URL も、エンコード後の長さで判定する。
    const nextListQuery = new URLSearchParams(
      serializePublicSearchParams(next),
    ).toString();
    const isTooLong =
      isSearchQueryTooLong(nextQuery) || isSearchQueryTooLong(nextListQuery);
    reportQueryLengthResult(!isTooLong);
    if (isTooLong) return false;
    void queryClient.prefetchInfiniteQuery(
      publicListQueryOptions(viewerId ?? null, nextQuery, fetcher),
    );
    return true;
  };

  const handleSearch = (values: SearchFormValues) => {
    const next = {
      systems: values.systems,
      phases: values.phases,
      dateFrom: values.dateFrom || null,
      dateTo: values.dateTo || null,
      following: values.following,
      q: values.q ?? '',
    };
    if (!prefetchSearch({ ...next, publicSort: queryParams.publicSort })) {
      return false;
    }
    void setQueryParams(next);
    return true;
  };

  const handleSortChange = (publicSort: PublicSortOption) => {
    if (!prefetchSearch({ ...queryParams, following, publicSort })) return;
    void setQueryParams({ publicSort });
  };

  const handleReset = () => {
    void handleSearch(DEFAULT_SEARCH_FORM_VALUES);
  };

  // 戻り値に展開すると E2E の抽出器がほかの操作まで追えなくなるので、名前を取り出す
  const { hasError, isRetrying } = getRetryState({
    data,
    isError: isError && !isInvalidSearch,
    isFetching,
    isPlaceholderData,
    errorUpdateCount,
  });

  return {
    values,
    publicSort: queryParams.publicSort,
    listQuery: serializePublicSearchParams(queryParams),
    queryLengthErrorId,
    clearQueryLengthError,
    data,
    sessions,
    totalCount,
    undatedCount,
    isDetailOpen,
    isListVisible,
    isWide,
    selectedSessionId,
    isFetching,
    isLoading: isFetching || (isPending && isListVisible),
    isFetchingNextPage,
    hasError,
    isRetrying,
    isInvalidSearch,
    hasNextPage,
    retry,
    loadMore,
    handleSearch,
    handleSortChange,
    handleReset,
  };
};
