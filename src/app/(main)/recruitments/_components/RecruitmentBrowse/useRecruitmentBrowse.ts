import { useMemo } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useQueryStates } from 'nuqs';

import {
  buildApiQueryString,
  publicListQueryOptions,
} from '../../../sessions/listQueries';
import {
  DEFAULT_PUBLIC_PHASES,
  publicSearchParamsParsers,
  serializePublicSearchParams,
} from '../../../sessions/searchParams';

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
  const values = {
    systems: queryParams.systems,
    phases: queryParams.phases,
    dateFrom: queryParams.dateFrom ?? '',
    dateTo: queryParams.dateTo ?? '',
    q: queryParams.q,
  };
  const query = buildApiQueryString(queryParams, queryParams.publicSort);
  const { queryLengthErrorId, reportQueryLengthResult } =
    useSearchQueryLengthError(query);
  const {
    data,
    isPending,
    isFetching,
    isFetchingNextPage,
    isError,
    hasNextPage,
    fetchNextPage,
    refetch,
    isPlaceholderData,
    errorUpdateCount,
  } = useInfiniteQuery({
    ...publicListQueryOptions(viewerId ?? null, query, fetcher),
    enabled: isListVisible,
  });
  const sessions = useMemo(
    () => data?.pages.flatMap((page) => page.sessions) ?? [],
    [data],
  );
  const totalCount = data?.pages.at(-1)?.totalCount ?? 0;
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
      q: values.q ?? '',
    };
    if (!prefetchSearch({ ...next, publicSort: queryParams.publicSort })) {
      return false;
    }
    void setQueryParams(next);
    return true;
  };

  const handleSortChange = (publicSort: PublicSortOption) => {
    if (!prefetchSearch({ ...queryParams, publicSort })) return;
    void setQueryParams({ publicSort });
  };

  const handleReset = () => {
    void handleSearch({
      systems: [],
      phases: DEFAULT_PUBLIC_PHASES,
      dateFrom: '',
      dateTo: '',
      q: '',
    });
  };

  return {
    values,
    publicSort: queryParams.publicSort,
    listQuery: serializePublicSearchParams(queryParams),
    queryLengthErrorId,
    data,
    sessions,
    totalCount,
    isDetailOpen,
    isListVisible,
    isWide,
    selectedSessionId,
    isFetching,
    isLoading: isFetching || (isPending && isListVisible),
    isFetchingNextPage,
    ...getRetryState({
      data,
      isError,
      isFetching,
      isPlaceholderData,
      errorUpdateCount,
    }),
    hasNextPage,
    retry,
    loadMore,
    handleSearch,
    handleSortChange,
    handleReset,
  };
};
