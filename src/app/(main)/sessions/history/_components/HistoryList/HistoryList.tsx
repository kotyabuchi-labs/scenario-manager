'use client';

import { useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { isNil } from 'ramda';

import { EmptyState } from '../../../_components/EmptyState';
import { SessionLoadMore } from '../../../_components/SessionLoadMore/SessionLoadMore';
import { SessionPagePanel } from '../../../_components/SessionPagePanel';
import { historyListQueryOptions } from '../../../listQueries';
import { HistoryYearSummary } from '../HistoryYearSummary';
import * as styles from './styles';

import { BrowseFilterClearButton } from '@/components/blocks/BrowsePanel';
import { getParticipantRoleLabel } from '@/components/blocks/ParticipantRoleBadge/labels';
import {
  PlayHistoryList,
  PlayHistoryMonth,
  PlayHistoryMonths,
  PlayHistoryRow,
  PlayHistoryRowSkeleton,
} from '@/components/blocks/PlayHistoryRow';
import { SearchQueryLengthAlert } from '@/components/blocks/SearchQueryLengthAlert';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { Badge } from '@/components/elements/badge/badge';
import { RetryButton } from '@/components/elements/retry-button';
import { SkeletonStatus } from '@/components/elements/skeleton';
import { ToggleGroup } from '@/components/elements/toggle-group/toggle-group';
import { groupByJstMonth } from '@/lib/groupByJstMonth';
import { getRetryState } from '@/lib/queryRetry';
import { toSessionSchedule } from '@/lib/sessionSchedule';

import type { UseQueryResult } from '@tanstack/react-query';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import type { HistoryOverview, HistorySortOption } from '../../../interface';
import type { HistoryFiltersState } from '../useHistoryFilters';

type HistoryListProps = {
  viewerId: string;
  fetcher?: typeof fetch;
  overview: Pick<
    UseQueryResult<HistoryOverview>,
    | 'data'
    | 'isLoading'
    | 'isError'
    | 'isFetching'
    | 'isPlaceholderData'
    | 'errorUpdateCount'
    | 'refetch'
  >;
  /** 条件の状態。親（HistoryBrowse）が useHistoryFilters で1回だけ作って渡す。 */
  historyFilters: HistoryFiltersState;
  filterAction?: ReactNode;
};

const SORT_OPTIONS = [
  { value: 'date_desc', item: '新しい順', label: '新しい順' },
  { value: 'date_asc', item: '古い順', label: '古い順' },
] satisfies { value: HistorySortOption; item: string; label: string }[];

/** 過去のセッションを年月ごとに並べ、一覧の状態と今年のまとめを表示する。 */
export const HistoryList = ({
  viewerId,
  fetcher,
  overview,
  historyFilters,
  filterAction,
}: HistoryListProps) => {
  const { isListVisible } = useTwoPaneState();
  const {
    filters,
    sort,
    query,
    listQuery,
    queryLengthErrorId,
    setSort,
    clear,
  } = historyFilters;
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
    ...historyListQueryOptions(viewerId, query, fetcher),
    enabled: isListVisible,
  });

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
  const totalCount = data?.pages.at(-1)?.totalCount;
  const hasFilters =
    filters.roles.length > 0 ||
    filters.statuses.length > 0 ||
    filters.systems.length > 0;
  const isEmpty =
    !isNil(data) && !isFetching && !isError && months.length === 0;
  const summary = overview.data?.summary;
  const { hasError, isRetrying } = getRetryState({
    data,
    isError,
    isFetching,
    isPlaceholderData,
    errorUpdateCount,
  });
  const overviewRetry = getRetryState(overview);

  return (
    <div className={styles.historyList_panel}>
      <SessionPagePanel
        title="過去のセッション"
        headingAction={
          isNil(totalCount) ? null : (
            <>
              <Badge size="sm" variant="muted" aria-hidden="true">
                {totalCount}
              </Badge>
              <span className={styles.historyList_srOnly}>{totalCount}件</span>
            </>
          )
        }
        actions={
          // 幅が足りないときは見出しの行が折り返し、「絞り込み」と並び替えが下の段に回る
          <>
            {filterAction}
            <ToggleGroup
              aria-label="並び替え"
              items={SORT_OPTIONS}
              value={sort}
              onValueChange={({ value }) => {
                const option = SORT_OPTIONS.find(
                  (item) => item.value === value,
                );
                if (!isNil(option)) setSort(option.value);
              }}
            />
          </>
        }
      >
        <div className={styles.historyList_content}>
          <SearchQueryLengthAlert failureId={queryLengthErrorId} />
          <HistoryYearSummary
            {...(isNil(summary) ? {} : { summary })}
            isLoading={overview.isLoading && !overviewRetry.isRetrying}
            isError={overviewRetry.hasError}
            isRetrying={overviewRetry.isRetrying}
            onRetry={() => void overview.refetch({ cancelRefetch: false })}
          />
          <div
            className={styles.historyList_content}
            aria-busy={isFetching && !isPending && !isFetchingNextPage}
          >
            {isPending && isListVisible && !isRetrying ? (
              <SkeletonStatus label="履歴を読み込み中">
                <PlayHistoryList>
                  <PlayHistoryRowSkeleton />
                  <PlayHistoryRowSkeleton />
                  <PlayHistoryRowSkeleton />
                </PlayHistoryList>
              </SkeletonStatus>
            ) : null}

            {months.length > 0 ? (
              <PlayHistoryMonths>
                {months.map(({ heading, items }) => (
                  <PlayHistoryMonth
                    key={heading}
                    heading={heading}
                    headingLevel="h2"
                  >
                    {items.map(({ session, date }) => (
                      <PlayHistoryRow
                        key={session.gameSessionId}
                        href={
                          `/sessions/history/${session.gameSessionId}${listQuery}` as Route
                        }
                        date={date}
                        systemName={session.scenario?.system?.name ?? null}
                        title={
                          session.sessionName ||
                          session.scenario?.name ||
                          '無題のセッション'
                        }
                        participants={session.participants}
                        durationMinutes={session.durationMinutes}
                        roleLabel={
                          isNil(session.myRole)
                            ? '主催'
                            : getParticipantRoleLabel(session.myRole)
                        }
                        sessionPhase={session.sessionPhase}
                      />
                    ))}
                  </PlayHistoryMonth>
                ))}
              </PlayHistoryMonths>
            ) : null}
            {isEmpty &&
              (hasFilters ? (
                <div className={styles.historyList_empty}>
                  <h2 className={styles.historyList_emptyTitle}>
                    条件に合うセッションはありません
                  </h2>
                  <p>絞り込みを外すと、ほかの履歴も出ます</p>
                  <BrowseFilterClearButton
                    label="条件をクリア"
                    onClick={clear}
                  />
                </div>
              ) : (
                <EmptyState type="history" />
              ))}
            {hasError ? (
              <div role="alert" className={styles.historyList_notice}>
                <p>
                  参加履歴の一覧を取得できませんでした。もう一度お試しください。
                </p>
                <RetryButton
                  onClick={() => void refetch({ cancelRefetch: false })}
                  loading={isRetrying}
                />
              </div>
            ) : null}
            {hasNextPage ? (
              <SessionLoadMore
                onClick={() => void fetchNextPage({ cancelRefetch: false })}
                disabled={isFetching}
                isLoading={isFetchingNextPage}
              />
            ) : null}
          </div>
        </div>
      </SessionPagePanel>
    </div>
  );
};

export type { HistoryListProps };
