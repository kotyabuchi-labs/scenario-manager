import { useQueryClient } from '@tanstack/react-query';
import { useQueryStates } from 'nuqs';

import {
  buildHistoryApiQueryString,
  historyListQueryOptions,
} from '../../listQueries';
import { toListQuery } from '../../routeState';
import { historySearchParamsParsers } from '../../searchParams';

import { useSearchQueryLengthError } from '@/hooks/useSearchQueryLengthError';
import { isSearchQueryTooLong } from '@/lib/searchQueryLength';

import type {
  HistorySortOption,
  RoleFilterValue,
  StatusFilterValue,
} from '../../interface';
import type { HistoryFiltersValue } from './HistoryFilters';

const getHistoryListQuery = (
  { roles, statuses, systems }: HistoryFiltersValue,
  sort: HistorySortOption,
) => {
  const listParams = new URLSearchParams();
  if (roles.length) listParams.set('roles', roles.join(','));
  if (statuses.length) listParams.set('statuses', statuses.join(','));
  if (systems.length) listParams.set('historySystems', systems.join(','));
  if (sort !== 'date_desc') listParams.set('historySort', sort);
  return toListQuery('/sessions/history', listParams);
};

const toApiQuery = (
  { roles, statuses, systems }: HistoryFiltersValue,
  sort: HistorySortOption,
) => buildHistoryApiQueryString(roles, statuses, systems, sort);

/** 履歴の条件を URL と同期し、変更先の一覧を先読みする。 */
export const useHistoryFilters = (viewerId: string, fetcher?: typeof fetch) => {
  const queryClient = useQueryClient();
  const [queryParams, setQueryParams] = useQueryStates(
    historySearchParamsParsers,
    { history: 'push', scroll: false, shallow: true },
  );
  const sort = queryParams.historySort;
  const filters: HistoryFiltersValue = {
    roles: queryParams.roles.filter(
      (role): role is RoleFilterValue =>
        role === 'keeper' || role === 'player' || role === 'spectator',
    ),
    statuses: queryParams.statuses.filter(
      (status): status is StatusFilterValue =>
        status === 'completed' || status === 'cancelled',
    ),
    systems: queryParams.historySystems,
  };
  const query = toApiQuery(filters, sort);
  const { queryLengthErrorId, reportQueryLengthResult } =
    useSearchQueryLengthError(query);

  const prefetchSearch = (
    next: HistoryFiltersValue,
    nextSort: HistorySortOption,
  ) => {
    const nextListQuery = getHistoryListQuery(next, nextSort);
    const isTooLong = isSearchQueryTooLong(nextListQuery.slice(1));
    reportQueryLengthResult(!isTooLong);
    if (isTooLong) return false;
    void queryClient.prefetchInfiniteQuery(
      historyListQueryOptions(viewerId, toApiQuery(next, nextSort), fetcher),
    );
    return true;
  };

  const setFilters = (next: HistoryFiltersValue) => {
    if (!prefetchSearch(next, sort)) return;
    void setQueryParams({
      roles: next.roles,
      statuses: next.statuses,
      historySystems: next.systems,
    });
  };

  const setSort = (historySort: HistorySortOption) => {
    if (!prefetchSearch(filters, historySort)) return;
    void setQueryParams({ historySort });
  };

  return {
    filters,
    sort,
    query,
    listQuery: getHistoryListQuery(filters, sort),
    setFilters,
    setSort,
    clear: () => setFilters({ roles: [], statuses: [], systems: [] }),
    queryLengthErrorId,
  };
};

/** 履歴の条件と、その読み書き。一覧・左の列・縮めた一覧で同じものを使う。 */
export type HistoryFiltersState = ReturnType<typeof useHistoryFilters>;
