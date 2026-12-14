import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isNil } from 'ramda';

import { getCalendarMarkedDates } from '../../calendarMonth';
import {
  canShiftCalendarMonth,
  getCalendarRange,
  parseCalendarMonth,
} from '../../calendarRange';
import {
  calendarQueryOptions,
  nextUpcomingSessionQueryOptions,
} from '../../listQueries';
import { useUpcomingGroupCounts } from './useUpcomingGroupCounts';

import type { CalendarData } from '../../interface';
import type { UpcomingFiltersState } from '../useUpcomingFilters';

/** 左の列の件数・直近の日程・月の開催日を一覧と同じキャッシュから読む。 */
export const useSessionsSidePanel = (
  upcomingFilters: UpcomingFiltersState,
  viewerId: string,
  serverToday: string,
  showSidebar: boolean,
  fetcher?: typeof fetch,
) => {
  const { params, setParams } = upcomingFilters;
  const counts = useUpcomingGroupCounts(
    viewerId,
    params.upcomingSort,
    params.group,
    showSidebar,
    fetcher,
  );
  const next = useQuery({
    ...nextUpcomingSessionQueryOptions(viewerId, fetcher),
    enabled: showSidebar,
  });
  const today = next.data?.today ?? serverToday;
  const month = isNil(parseCalendarMonth(params.month))
    ? today.slice(0, 7)
    : (params.month ?? today.slice(0, 7));
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const selectCalendarDates = useCallback(
    ({ sessions }: CalendarData) =>
      getCalendarMarkedDates(sessions, getCalendarRange(year, monthNumber)),
    [year, monthNumber],
  );
  const calendar = useQuery({
    ...calendarQueryOptions(viewerId, year, monthNumber, fetcher),
    enabled: showSidebar,
    select: selectCalendarDates,
  });

  const changeMonth = (delta: number) => {
    const target = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
    void setParams({ month: target.toISOString().slice(0, 7), day: null });
  };

  return {
    counts,
    nextSession: next.data,
    isNextSessionError: next.isError,
    today,
    month,
    markedDates: calendar.isPlaceholderData ? [] : (calendar.data ?? []),
    isCalendarError: calendar.isError,
    onPreviousMonth: canShiftCalendarMonth(year, monthNumber, -1)
      ? () => changeMonth(-1)
      : undefined,
    onNextMonth: canShiftCalendarMonth(year, monthNumber, 1)
      ? () => changeMonth(1)
      : undefined,
  };
};
