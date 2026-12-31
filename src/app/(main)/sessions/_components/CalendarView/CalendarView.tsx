'use client';

import { useId, useMemo } from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react/ssr';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { isNil } from 'ramda';

import {
  getCalendarAvailabilityEntries,
  getCalendarMonthSessions,
  getCalendarSessionEntries,
  getCalendarWeeks,
} from '../../calendarMonth';
import {
  canShiftCalendarMonth,
  getCalendarRange,
  parseCalendarMonth,
} from '../../calendarRange';
import {
  calendarAvailabilityQueryOptions,
  calendarQueryOptions,
  upcomingListQueryOptions,
} from '../../listQueries';
import { toListQuery } from '../../routeState';
import { serializeUpcomingSearchParams } from '../../searchParams';
import { getUpcomingGroupVisibility } from '../../upcomingGroups';
import { CalendarAgenda } from './CalendarAgenda';
import { CalendarLegend } from './CalendarLegend';
import { CalendarMonthSessions } from './CalendarMonthSessions';
import { CalendarMonthTable } from './CalendarMonthTable';
import * as styles from './styles';
import { useMonthGesture } from './useMonthGesture';

import { LabeledSwitch } from '@/components/blocks/LabeledSwitch';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { RetryButton } from '@/components/elements/retry-button';
import { SkeletonStatus } from '@/components/elements/skeleton';
import { getRetryState } from '@/lib/queryRetry';

import type { UpcomingFiltersState } from '../useUpcomingFilters';

type CalendarViewProps = {
  upcomingFilters: UpcomingFiltersState;
  fetcher?: typeof fetch;
  viewerId?: string | null;
  /** サーバーが決めた日本時間の今日（YYYY-MM-DD）。 */
  today: string;
};

const scrollToDay = (element: HTMLElement | null) => {
  // CSS で非表示のマス・行にはレイアウト上のボックスがなく、スクロールしない。
  element?.scrollIntoView?.({ block: 'nearest' });
};

/** URL と問い合わせをカレンダーとセッション一覧につなぐ。 */
export const CalendarView = ({
  upcomingFilters,
  fetcher,
  viewerId = null,
  today,
}: CalendarViewProps) => {
  const { isListVisible } = useTwoPaneState();
  const headingId = useId();
  const { params, setParams } = upcomingFilters;
  const { availability, day, group, upcomingSort } = params;
  const { showScheduled, unscheduledGroup } = getUpcomingGroupVisibility(group);
  const { year, month } = parseCalendarMonth(params.month) ?? {
    year: Number(today.slice(0, 4)),
    month: Number(today.slice(5, 7)),
  };
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const listQuery = toListQuery(
    '/sessions',
    serializeUpcomingSearchParams({
      ...params,
      view: 'calendar',
      month: monthKey,
    }),
  );

  const calendar = useQuery({
    ...calendarQueryOptions(viewerId, year, month, fetcher),
    enabled: isListVisible,
  });
  const overlay = useQuery({
    ...calendarAvailabilityQueryOptions(viewerId, year, month, fetcher),
    enabled: isListVisible && availability,
  });
  const unscheduled = useInfiniteQuery({
    ...upcomingListQueryOptions(
      viewerId,
      upcomingSort,
      unscheduledGroup ?? 'unscheduled',
      fetcher,
    ),
    enabled: isListVisible && !isNil(unscheduledGroup),
  });
  // 月の移動中は、前の月と日付が重なるマスにも古いデータを入れない。
  const sessions = calendar.isPlaceholderData
    ? undefined
    : calendar.data?.sessions;
  const blocks =
    availability && !overlay.isPlaceholderData
      ? overlay.data?.blocks
      : undefined;
  const range = useMemo(() => getCalendarRange(year, month), [year, month]);
  const weeks = useMemo(
    () => getCalendarWeeks(year, month, today),
    [year, month, today],
  );
  const sessionEntries = useMemo(
    () => getCalendarSessionEntries(sessions ?? [], range),
    [sessions, range],
  );
  const availabilityEntries = useMemo(
    () => getCalendarAvailabilityEntries(blocks ?? [], range),
    [blocks, range],
  );
  const monthSessions = useMemo(
    () => getCalendarMonthSessions(sessions ?? [], sessionEntries, monthKey),
    [sessions, sessionEntries, monthKey],
  );
  const availabilityTitles = new Map<string, string>();
  for (const [dateKey, entries] of availabilityEntries) {
    if (!dateKey.startsWith(monthKey)) continue;
    for (const { gameSessionId, title } of entries) {
      availabilityTitles.set(gameSessionId, title);
    }
  }

  const canGoBack = canShiftCalendarMonth(year, month, -1);
  const canGoForward = canShiftCalendarMonth(year, month, 1);
  const handleMonthChange = (delta: -1 | 1) => {
    const target = new Date(Date.UTC(year, month - 1 + delta, 1));
    void setParams(
      { month: target.toISOString().slice(0, 7), day: null },
      { history: 'replace' },
    );
  };
  const gestureRef = useMonthGesture((delta) => {
    if (canShiftCalendarMonth(year, month, delta)) handleMonthChange(delta);
  });
  const calendarRetry = getRetryState(calendar);
  const overlayRetry = getRetryState(overlay);
  const isCalendarLoading =
    isListVisible &&
    calendar.isFetching &&
    (calendar.isPending || calendar.isPlaceholderData);
  const isOverlayLoading =
    isListVisible &&
    availability &&
    overlay.isFetching &&
    (overlay.isPending || overlay.isPlaceholderData);
  const isScheduledEmpty =
    calendar.isSuccess &&
    !calendar.isFetching &&
    !calendar.isPlaceholderData &&
    monthSessions.length === 0;
  const calendarDays = {
    weeks,
    sessionEntries,
    availabilityEntries,
    listQuery,
    highlightedDate: isListVisible ? day : null,
    scrollToDay,
    isBusy: isCalendarLoading || isOverlayLoading,
  };

  return (
    <div className={styles.calendar_layout}>
      <section className={styles.calendar_section} aria-labelledby={headingId}>
        <div className={styles.calendar_header}>
          <h2
            id={headingId}
            aria-live="polite"
            className={styles.calendar_title}
          >
            {`${year}年${month}月`}
          </h2>
          <div className={styles.calendar_switch}>
            <LabeledSwitch
              label="出したスケジュールを重ねる"
              leadingVisual={
                <span className={styles.legend_swatch({ outlined: true })} />
              }
              checked={availability}
              onCheckedChange={({ checked }) =>
                void setParams(
                  { availability: checked },
                  { history: 'replace' },
                )
              }
            />
          </div>
          <hr className={styles.calendar_divider} />
          <div className={styles.calendar_monthNav}>
            <IconButton
              type="button"
              variant="subtle"
              status="secondary"
              size="sm"
              aria-label="前の月"
              aria-disabled={!canGoBack}
              onClick={canGoBack ? () => handleMonthChange(-1) : undefined}
            >
              <CaretLeft aria-hidden="true" />
            </IconButton>
            <IconButton
              type="button"
              variant="subtle"
              status="secondary"
              size="sm"
              aria-label="次の月"
              aria-disabled={!canGoForward}
              onClick={canGoForward ? () => handleMonthChange(1) : undefined}
            >
              <CaretRight aria-hidden="true" />
            </IconButton>
          </div>
        </div>
        <CalendarLegend
          isAvailabilityShown={availability}
          availabilityTitles={[...availabilityTitles.values()]}
        />
        {calendarRetry.hasError ? (
          <p role="alert" className={styles.calendar_message}>
            カレンダーを取得できませんでした。
            <RetryButton
              variant="ghost"
              status="secondary"
              onClick={() => void calendar.refetch({ cancelRefetch: false })}
              loading={calendarRetry.isRetrying}
            />
          </p>
        ) : null}
        {availability && overlayRetry.hasError ? (
          <p role="alert" className={styles.calendar_message}>
            出したスケジュールを取得できませんでした。
            <RetryButton
              variant="ghost"
              status="secondary"
              onClick={() => void overlay.refetch({ cancelRefetch: false })}
              loading={overlayRetry.isRetrying}
            />
          </p>
        ) : null}
        {isScheduledEmpty ? (
          <p className={styles.calendar_message}>
            この月に日程が決まったセッションはありません
          </p>
        ) : null}
        {availability &&
        overlay.isSuccess &&
        !overlay.isFetching &&
        !overlay.isPlaceholderData &&
        availabilityTitles.size === 0 ? (
          <p className={styles.calendar_message}>
            この月に出したスケジュールはありません
          </p>
        ) : null}
        {isCalendarLoading ? (
          <SkeletonStatus label="カレンダーを読み込み中" />
        ) : null}
        {isOverlayLoading ? (
          <SkeletonStatus label="出したスケジュールを読み込み中" />
        ) : null}
        <div ref={gestureRef} className={styles.calendar_gestureArea}>
          <CalendarMonthTable headingId={headingId} {...calendarDays} />
          <CalendarAgenda {...calendarDays} />
        </div>
      </section>
      <CalendarMonthSessions
        listQuery={listQuery}
        scheduled={
          showScheduled
            ? {
                rows: monthSessions,
                isLoading: isCalendarLoading && !calendarRetry.isRetrying,
                isEmpty: isScheduledEmpty,
                isError: calendarRetry.hasError,
                isRetrying: calendarRetry.isRetrying,
                onRetry: () => void calendar.refetch({ cancelRefetch: false }),
              }
            : undefined
        }
        unscheduled={
          isNil(unscheduledGroup)
            ? undefined
            : { group: unscheduledGroup, query: unscheduled }
        }
      />
    </div>
  );
};
