'use client';

import { useCallback, useMemo } from 'react';
import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useQueryState } from 'nuqs';
import { isNil } from 'ramda';

import { scenarioListQueryOptions } from '../listQuery';
import { SCENARIO_DETAIL_PATH, SCENARIO_LIST_PATH } from '../routePaths';
import {
  DEFAULT_FILTER,
  getEncodedListSearchQuery,
  searchParamsParsers,
  serializeSearchParams,
} from '../searchParams';
import { ScenarioListPanel } from './ScenarioListPanel';
import { useRetainedScenarioList } from './useRetainedScenarioList';

import {
  useFilterDraft,
  useFilterState,
} from '@/components/blocks/FilterPanel';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { useAuth } from '@/context';
import { getRetryState } from '@/lib/queryRetry';
import { isSearchQueryTooLong } from '@/lib/searchQueryLength';

import type { ScenarioSystem, SortOption, Tag } from '../interface';
import type { FilterParams } from '../searchParams';

type ScenariosContentProps = {
  systems: ScenarioSystem[];
  tags: Tag[];
};

export const ScenariosContent = ({ systems, tags }: ScenariosContentProps) => {
  const pathname = usePathname();
  const { user } = useAuth();
  const viewerId = user?.userId ?? null;
  const queryClient = useQueryClient();
  const { isDetailOpen, isListVisible } = useTwoPaneState();
  const selectedScenarioId = SCENARIO_DETAIL_PATH.exec(pathname)?.[1];
  const [sort, setSort] = useQueryState('sort', {
    ...searchParamsParsers.sort,
    history: 'push',
    shallow: true,
    scroll: false,
  });
  const prefetchFilter = useCallback(
    (next: FilterParams) => {
      void queryClient.prefetchInfiniteQuery(
        scenarioListQueryOptions(viewerId, next, sort),
      );
    },
    [queryClient, sort, viewerId],
  );

  const serializeQuery = useCallback(
    (next: FilterParams, nextSort = sort) =>
      getEncodedListSearchQuery({ ...next, sort: nextSort }),
    [sort],
  );
  const draftState = useFilterDraft({
    onCommit: prefetchFilter,
    serializeQuery,
  });
  const {
    committed,
    validateQueryLength,
    reportQueryLengthResult,
    clearQueryLengthError,
  } = draftState;
  const validateFilter = useCallback(
    (next: FilterParams) => !isSearchQueryTooLong(serializeQuery(next)),
    [serializeQuery],
  );
  const handleFilterValidation = useCallback(
    (isValid: boolean, current: FilterParams) => {
      reportQueryLengthResult(isValid, serializeQuery(current));
    },
    [reportQueryLengthResult, serializeQuery],
  );
  const handleClearFilters = useCallback(
    (next: FilterParams) => {
      clearQueryLengthError();
      prefetchFilter(next);
    },
    [clearQueryLengthError, prefetchFilter],
  );
  const filterState = useFilterState({
    validateFilter,
    onValidationResult: handleFilterValidation,
    onClear: handleClearFilters,
  });
  const {
    data: currentData,
    isPending,
    isFetching,
    isPlaceholderData,
    isError: isFetchError,
    errorUpdateCount,
    isFetchNextPageError,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    ...scenarioListQueryOptions(viewerId, committed, sort),
    enabled: isListVisible,
    // 個人の分類件数を含むので、閲覧者が切り替わったら前の結果を引き継がない。
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === viewerId
        ? keepPreviousData(previous)
        : undefined,
  });
  const retainedData = useRetainedScenarioList({
    viewerId,
    filter: committed,
    sort,
    isLoaded: !isNil(currentData) && !isPlaceholderData,
  });
  const data = currentData ?? (isFetchError ? retainedData : undefined);
  // 失敗した条件を取得し直している間は isFetchError が外れる。押した「再試行」が消えて
  // フォーカスを失わないよう、結果が出るまで失敗の知らせを残す。
  const isListError =
    isFetchError || (isPlaceholderData && errorUpdateCount > 0);
  const scenarios = useMemo(
    () => data?.pages.flatMap((page) => page.scenarios) ?? [],
    [data],
  );
  // 縮めた一覧にはお気に入りを出さないので、知らせない。
  const isFavoriteUnknown =
    !isListError &&
    !isDetailOpen &&
    scenarios.some(({ isFavorite }) => isNil(isFavorite));
  const latestPage = data?.pages.at(-1);

  // FilterPanel の選択肢へ変換
  const systemItems = useMemo(
    () =>
      systems.map((system) => ({
        systemId: system.systemId,
        name: system.name,
      })),
    [systems],
  );

  const tagItems = useMemo(
    () =>
      tags.map((tag) => ({
        tagId: tag.tagId,
        name: tag.name,
      })),
    [tags],
  );

  const handleSortChange = useCallback(
    (nextSort: SortOption) => {
      if (!validateQueryLength(serializeQuery(committed, nextSort))) return;
      void queryClient.prefetchInfiniteQuery(
        scenarioListQueryOptions(viewerId, committed, nextSort),
      );
      void setSort(nextSort);
    },
    [
      committed,
      queryClient,
      serializeQuery,
      setSort,
      validateQueryLength,
      viewerId,
    ],
  );

  const loadNextPage = () => {
    void fetchNextPage({ cancelRefetch: false });
  };
  const retry = () => {
    if (isFetchNextPageError) {
      loadNextPage();
    } else {
      void refetch({ cancelRefetch: false });
    }
  };
  const { hasError, isRetrying } = getRetryState({
    data,
    isError: isListError,
    isFetching,
    isPlaceholderData,
    errorUpdateCount,
  });
  const listHref = serializeSearchParams(SCENARIO_LIST_PATH, {
    ...committed,
    sort,
  });
  return (
    <ScenarioListPanel
      systems={systemItems}
      tags={tagItems}
      draftState={draftState}
      filterState={filterState}
      scenarios={scenarios}
      totalCount={latestPage?.totalCount ?? 0}
      categoryCounts={latestPage?.categoryCounts}
      sort={sort}
      onSortChange={handleSortChange}
      isLoading={isPending && !isRetrying}
      isFetching={isFetching}
      isShowingPreviousData={isPlaceholderData}
      isCountUnknown={isNil(currentData)}
      hasMore={hasNextPage && !isPlaceholderData && !hasError}
      isLoadingMore={isFetchingNextPage}
      onLoadMore={loadNextPage}
      isFavoriteUnknown={isFavoriteUnknown}
      {...(hasError || isFavoriteUnknown ? { onRetry: retry } : {})}
      // 「もっと見る」の取得中に、押していない「再試行」を読み込み中にしない
      isRetrying={
        isRetrying || (isFavoriteUnknown && isFetching && !isFetchingNextPage)
      }
      onResetFilters={() => draftState.commitWith(DEFAULT_FILTER)}
      listHref={listHref}
      variant={isDetailOpen ? 'compact' : 'grid'}
      {...(selectedScenarioId ? { selectedScenarioId } : {})}
    />
  );
};
