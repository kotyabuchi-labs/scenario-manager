'use client';

import { useQueryStates } from 'nuqs';

import { toListQuery } from '../routeState';
import {
  serializeUpcomingSearchParams,
  upcomingSearchParamsParsers,
} from '../searchParams';

/** 予定セッションの表示条件と一覧に戻るためのクエリを共有する。 */
export const useUpcomingFilters = () => {
  const [params, setParams] = useQueryStates(upcomingSearchParamsParsers, {
    history: 'push',
    scroll: false,
    shallow: true,
  });
  const listQuery = toListQuery(
    '/sessions',
    serializeUpcomingSearchParams(params),
  );

  return { params, setParams, listQuery };
};

export type UpcomingFiltersState = ReturnType<typeof useUpcomingFilters>;
