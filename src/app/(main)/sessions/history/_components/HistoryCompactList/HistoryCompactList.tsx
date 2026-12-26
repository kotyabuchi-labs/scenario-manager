'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { isNil } from 'ramda';

import { SessionLoadMore } from '../../../_components/SessionLoadMore/SessionLoadMore';
import { historyListQueryOptions } from '../../../listQueries';
import { buildSessionListHref } from '../../../routeState';
import { HistorySidePanel } from '../HistorySidePanel';
import { formatHistoryFilterSummary } from './filterSummary';
import { HistoryCompactRow } from './HistoryCompactRow';
import { HistoryCompactRowSkeleton } from './HistoryCompactRowSkeleton';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
  browseCompactBackLink,
} from '@/components/blocks/BrowsePanel';
import { FilterSheet } from '@/components/blocks/FilterSheet';
import { getParticipantRoleLabel } from '@/components/blocks/ParticipantRoleBadge/labels';
import { SearchQueryLengthAlert } from '@/components/blocks/SearchQueryLengthAlert';
import { Badge } from '@/components/elements/badge';
import { RetryButton } from '@/components/elements/retry-button';
import { SkeletonStatus } from '@/components/elements/skeleton';
import { SessionPhases } from '@/db/enum';
import { groupByJstMonth } from '@/lib/groupByJstMonth';
import { getRetryState } from '@/lib/queryRetry';
import { toSessionSchedule } from '@/lib/sessionSchedule';
import { underlineLabel } from '@/styles/interaction';

import type { Route } from 'next';
import type { HistoryOverview } from '../../../interface';
import type { HistorySidePanelProps } from '../HistorySidePanel';
import type { HistoryFiltersState } from '../useHistoryFilters';

type HistoryCompactListProps = {
  viewerId: string;
  selectedSessionId?: string | undefined;
  historyFilters: HistoryFiltersState;
  facets?: HistoryOverview['facets'];
  groupCounts: HistorySidePanelProps['groupCounts'];
  fetcher?: typeof fetch;
};

/** 履歴詳細の隣で月別の履歴を表示し、絞り込みと詳細間の移動を提供する。 */
export const HistoryCompactList = ({
  viewerId,
  selectedSessionId,
  historyFilters,
  facets,
  groupCounts,
  fetcher,
}: HistoryCompactListProps) => {
  const titleId = useId();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const selectedRowRef = useRef<HTMLAnchorElement>(null);
  const { filters, sort, query, listQuery, setFilters, queryLengthErrorId } =
    historyFilters;
  const {
    data,
    isPending,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    isError,
    isPlaceholderData,
    hasNextPage,
    fetchNextPage,
    refetch,
    errorUpdateCount,
  } = useInfiniteQuery(historyListQueryOptions(viewerId, query, fetcher));

  const months = useMemo(() => {
    const sessions = data?.pages.flatMap((page) => page.sessions) ?? [];
    return groupByJstMonth(
      sessions.map((session) => ({
        session,
        date: toSessionSchedule(
          session.scheduleTimeBlocks,
          session.scheduleDate,
        )[0]?.date,
      })),
      ({ date }) => date,
    );
  }, [data]);

  const hasSelectedRow = months.some(({ items }) =>
    items.some(({ session }) => session.gameSessionId === selectedSessionId),
  );
  const visibleSelectedId = hasSelectedRow ? selectedSessionId : undefined;
  const totalCount = data?.pages.at(-1)?.totalCount;
  const activeFilterCount =
    filters.roles.length + filters.statuses.length + filters.systems.length;
  const queryLengthAlert = (
    <SearchQueryLengthAlert failureId={queryLengthErrorId} />
  );

  const { hasError, isRetrying } = getRetryState({
    data,
    isError,
    isFetching,
    isPlaceholderData,
    errorUpdateCount,
  });

  // 選択中の行が取得されたときや、別の詳細に切り替えたときに追従する。
  useEffect(() => {
    if (isNil(visibleSelectedId)) return;
    selectedRowRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [visibleSelectedId]);

  const handleLoadMore = () => void fetchNextPage({ cancelRefetch: false });
  const handleRetry = isFetchNextPageError
    ? handleLoadMore
    : () => void refetch({ cancelRefetch: false });

  return (
    <BrowsePanel
      as="nav"
      layout="compact"
      aria-labelledby={titleId}
      fixedHeader={
        <>
          <BrowsePanelHeader
            id={titleId}
            title="過去のセッション"
            layout="compact"
            backLink={
              <Link
                href={buildSessionListHref('/sessions/history', listQuery)}
                className={browseCompactBackLink}
              >
                <ArrowLeft size={18} aria-hidden="true" />
                <span className={underlineLabel}>一覧に戻る</span>
              </Link>
            }
            titleAddon={
              isNil(totalCount) ? null : (
                <Badge size="sm" variant="muted">
                  {totalCount}
                  <span className={styles.srOnly}>件</span>
                </Badge>
              )
            }
            actions={
              <FilterSheet
                activeFilterCount={activeFilterCount}
                totalCount={isPlaceholderData ? undefined : totalCount}
                open={isSheetOpen}
                onOpenChange={setIsSheetOpen}
              >
                {isSheetOpen ? queryLengthAlert : null}
                <HistorySidePanel
                  groupCounts={groupCounts}
                  filters={filters}
                  {...(isNil(facets) ? {} : { facets })}
                  onFiltersChange={setFilters}
                  onNavigate={() => setIsSheetOpen(false)}
                  variant="sheet"
                />
              </FilterSheet>
            }
            summary={formatHistoryFilterSummary(
              filters,
              facets?.systems ?? [],
              sort,
            )}
          />
          {isSheetOpen ? null : queryLengthAlert}
        </>
      }
    >
      <div
        className={styles.compactList_groups}
        aria-busy={isFetching && !isPending && !isFetchingNextPage}
      >
        {isPending && !isRetrying ? (
          <SkeletonStatus label="履歴を読み込み中">
            <ul className={styles.compactList_rows}>
              <HistoryCompactRowSkeleton />
              <HistoryCompactRowSkeleton />
              <HistoryCompactRowSkeleton />
            </ul>
          </SkeletonStatus>
        ) : null}
        {months.map(({ heading, items }, monthIndex) => (
          <section
            key={heading}
            aria-labelledby={`${titleId}-month-${monthIndex}`}
            className={styles.compactList_month}
          >
            <h3
              id={`${titleId}-month-${monthIndex}`}
              className={styles.compactList_monthHeading}
            >
              {heading}
            </h3>
            <ul className={styles.compactList_rows}>
              {items.map(({ session, date }) => {
                const {
                  gameSessionId,
                  scenario,
                  sessionName,
                  sessionPhase,
                  myRole,
                } = session;
                const isSelected = gameSessionId === selectedSessionId;
                return (
                  <HistoryCompactRow
                    key={gameSessionId}
                    href={
                      `/sessions/history/${gameSessionId}${listQuery}` as Route
                    }
                    date={date}
                    systemName={scenario?.system?.name ?? 'システム未設定'}
                    title={sessionName || scenario?.name || '無題のセッション'}
                    roleLabel={getParticipantRoleLabel(myRole ?? 'host')}
                    phaseLabel={SessionPhases[sessionPhase].label}
                    isSelected={isSelected}
                    {...(isSelected ? { ref: selectedRowRef } : {})}
                  />
                );
              })}
            </ul>
          </section>
        ))}
        {hasNextPage && (!isFetchNextPageError || isFetchingNextPage) ? (
          <SessionLoadMore
            onClick={handleLoadMore}
            disabled={isFetching}
            isLoading={isFetchingNextPage}
          />
        ) : null}
        {hasError ? (
          <div role="alert" className={styles.compactList_notice}>
            <p>
              参加履歴の一覧を取得できませんでした。もう一度お試しください。
            </p>
            <RetryButton onClick={handleRetry} loading={isRetrying} />
          </div>
        ) : null}
        {!isPending && !isFetching && !hasError && months.length === 0 ? (
          <p className={styles.compactList_notice}>
            条件に合うセッションはありません
          </p>
        ) : null}
      </div>
    </BrowsePanel>
  );
};

export type { HistoryCompactListProps };
