'use client';

import { useId, useState } from 'react';
import { CaretDown } from '@phosphor-icons/react/ssr';
import { useInfiniteQuery } from '@tanstack/react-query';
import { isNil } from 'ramda';

import { upcomingListQueryOptions } from '../../listQueries';
import { getUpcomingSectionTitle } from '../../upcomingGroups';
import { EmptyState } from '../EmptyState';
import { SessionList, SessionListSkeleton } from '../SessionList';
import { SessionLoadMore } from '../SessionLoadMore/SessionLoadMore';
import * as styles from './styles';

import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { Badge } from '@/components/elements/badge';
import { RetryButton } from '@/components/elements/retry-button';
import { getRetryState } from '@/lib/queryRetry';
import { underlineLabel } from '@/styles/interaction';

import type { Route } from 'next';
import type { NextUpcomingSession, UpcomingSortOption } from '../../interface';
import type { UpcomingListGroup } from '../../upcomingGroups';

const emptyMessages = {
  unscheduled: '日程未定のセッションはありません',
  adjusting: '日程調整中のセッションはありません',
  recruiting: '募集中のセッションはありません',
} satisfies Record<Exclude<UpcomingListGroup, 'all' | 'scheduled'>, string>;

const sortNotes = {
  date_asc: '開催日順',
  created_desc: '登録日順',
} satisfies Record<UpcomingSortOption, string>;

type UpcomingSessionGroupProps = {
  group: Exclude<UpcomingListGroup, 'all'>;
  viewerId: string | null;
  sort: UpcomingSortOption;
  fetcher: typeof fetch | undefined;
  listQuery: string;
  nextSession?: NextUpcomingSession | null | undefined;
};

export const UpcomingSessionGroup = ({
  group,
  viewerId,
  sort,
  fetcher,
  listQuery,
  nextSession,
}: UpcomingSessionGroupProps) => {
  const { isListVisible } = useTwoPaneState();
  const [isExpanded, setIsExpanded] = useState(true);
  const countId = useId();
  const contentId = useId();
  const query = useInfiniteQuery({
    ...upcomingListQueryOptions(viewerId, sort, group, fetcher),
    enabled: isListVisible,
  });
  const sessions = query.data?.pages.flatMap((page) => page.sessions) ?? [];
  const totalCount = query.data?.pages.at(-1)?.totalCount;
  const { hasError, isRetrying } = getRetryState(query);
  const isScheduled = group === 'scheduled';
  const title = getUpcomingSectionTitle(group);
  const titleId = isScheduled ? 'scheduled-title' : 'unscheduled-title';

  return (
    <section className={styles.sessionSection} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.sectionTitle}>
        <button
          type="button"
          className={styles.sectionToggle}
          aria-describedby={isNil(totalCount) ? undefined : countId}
          aria-expanded={isExpanded}
          aria-controls={contentId}
          onClick={() => setIsExpanded((expanded) => !expanded)}
        >
          <CaretDown className={styles.sectionCaret} size={20} aria-hidden />
          <span className={underlineLabel}>{title}</span>
          {/* 件数と補足は見た目だけ。件数は下の説明文で読み上げる */}
          {isNil(totalCount) ? null : (
            <Badge size="sm" variant="muted" aria-hidden="true">
              {totalCount}
            </Badge>
          )}
          <span className={styles.sectionNote} aria-hidden="true">
            {isScheduled ? sortNotes[sort] : '日程未定の卓'}
          </span>
        </button>
      </h2>
      {isNil(totalCount) ? null : (
        <span className={styles.srOnly} id={countId}>
          {totalCount}件
        </span>
      )}
      <div
        id={contentId}
        className={styles.sectionContent}
        hidden={!isExpanded}
        aria-busy={
          query.isFetching && !query.isPending && !query.isFetchingNextPage
        }
      >
        {hasError ? (
          <div role="alert" className={styles.sectionNotice}>
            <span>
              セッションの一覧を取得できませんでした。もう一度お試しください。
            </span>
            <RetryButton
              variant="outline"
              status="secondary"
              onClick={() => void query.refetch({ cancelRefetch: false })}
              loading={isRetrying}
            />
          </div>
        ) : null}
        {query.isPending && isListVisible && !isRetrying ? (
          <SessionListSkeleton label={`${title}を読み込み中`} />
        ) : !isNil(query.data) &&
          !query.isFetching &&
          !query.isError &&
          sessions.length === 0 ? (
          isScheduled ? (
            <EmptyState type="upcoming" />
          ) : (
            <p className={styles.sectionNotice}>{emptyMessages[group]}</p>
          )
        ) : (
          <SessionList
            sessions={sessions}
            getHref={(session) =>
              `/sessions/${session.gameSessionId}${listQuery}` as Route
            }
            nextSession={nextSession}
          />
        )}
        {query.hasNextPage ? (
          <SessionLoadMore
            onClick={() => void query.fetchNextPage({ cancelRefetch: false })}
            disabled={query.isFetching}
            isLoading={query.isFetchingNextPage}
          />
        ) : null}
      </div>
    </section>
  );
};
