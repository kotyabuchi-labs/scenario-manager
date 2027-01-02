import { useEffect, useRef } from 'react';
import { isNil } from 'ramda';

import { getUpcomingSectionTitle } from '../../upcomingGroups';
import { SessionLoadMore } from '../SessionLoadMore/SessionLoadMore';
import { SessionCompactGroupHeading } from './SessionCompactGroupHeading';
import { SessionCompactRow } from './SessionCompactRow';
import { SessionCompactRowsSkeleton } from './SessionCompactRowsSkeleton';
import * as styles from './styles';

import {
  browseCompactNotice,
  browseCompactRows,
} from '@/components/blocks/BrowsePanel';
import { RetryButton } from '@/components/elements/retry-button';
import { getRetryState } from '@/lib/queryRetry';

import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query';
import type { UpcomingSessionPage } from '../../interface';
import type { UpcomingListGroup } from '../../upcomingGroups';

type SessionCompactGroupProps = {
  group: Exclude<UpcomingListGroup, 'all'>;
  query: UseInfiniteQueryResult<InfiniteData<UpcomingSessionPage>>;
  listQuery: string;
  selectedSessionId?: string | undefined;
  /** 見出しの横に件数バッジを出す（セッション一覧のカレンダーの右の列） */
  showCount?: boolean;
};

export const SessionCompactGroup = ({
  group,
  query,
  listQuery,
  selectedSessionId,
  showCount = false,
}: SessionCompactGroupProps) => {
  const title = getUpcomingSectionTitle(group);
  const sessions = query.data?.pages.flatMap(({ sessions }) => sessions) ?? [];
  const selectedRowRef = useRef<HTMLAnchorElement>(null);
  const visibleSelectedId = sessions.find(
    ({ gameSessionId }) => gameSessionId === selectedSessionId,
  )?.gameSessionId;
  const { hasError, isRetrying } = getRetryState(query);
  const isInitialLoading = isNil(query.data) && query.isFetching && !isRetrying;
  const count =
    showCount && !hasError ? query.data?.pages[0]?.totalCount : undefined;

  useEffect(() => {
    if (isNil(visibleSelectedId)) return;
    selectedRowRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [visibleSelectedId]);

  return (
    <section aria-label={title} className={styles.compactGroup_section}>
      <SessionCompactGroupHeading title={title} count={count} />
      {isInitialLoading ? (
        <SessionCompactRowsSkeleton />
      ) : sessions.length > 0 || query.isFetching ? (
        <ul
          className={browseCompactRows}
          aria-busy={query.isFetching && !query.isFetchingNextPage}
        >
          {sessions.map((session) => {
            const isSelected = session.gameSessionId === selectedSessionId;
            return (
              <li key={session.gameSessionId}>
                <SessionCompactRow
                  session={session}
                  listQuery={listQuery}
                  isSelected={isSelected}
                  {...(isSelected ? { ref: selectedRowRef } : {})}
                />
              </li>
            );
          })}
        </ul>
      ) : null}
      {query.hasNextPage ? (
        <SessionLoadMore
          onClick={() => void query.fetchNextPage({ cancelRefetch: false })}
          disabled={query.isFetching}
          isLoading={query.isFetchingNextPage}
        />
      ) : null}
      {hasError ? (
        <div role="alert" className={browseCompactNotice}>
          <p>セッションの一覧を取得できませんでした</p>
          <RetryButton
            onClick={() => void query.refetch({ cancelRefetch: false })}
            loading={isRetrying}
          />
        </div>
      ) : null}
      {query.isSuccess && !query.isFetching && sessions.length === 0 ? (
        <p className={browseCompactNotice}>
          {group === 'scheduled'
            ? '日程が決まったセッションはありません'
            : '日程調整中・募集中のセッションはありません'}
        </p>
      ) : null}
    </section>
  );
};

export type { SessionCompactGroupProps };
