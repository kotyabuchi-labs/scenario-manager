import { useEffect, useRef } from 'react';
import { isNil } from 'ramda';

import { getUpcomingSectionTitle } from '../../upcomingGroups';
import { SessionLoadMore } from '../SessionLoadMore/SessionLoadMore';
import { SessionCompactGroupHeading } from './SessionCompactGroupHeading';
import { SessionCompactRow } from './SessionCompactRow';
import { SessionCompactRowsSkeleton } from './SessionCompactRowsSkeleton';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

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
  const isInitialLoading = isNil(query.data) && query.isFetching;
  const hasError = query.isError && !query.isFetching;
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
          className={styles.compactList_rows}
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
        <div role="alert" className={styles.compactList_notice}>
          <p>一覧を取得できませんでした。もう一度お試しください。</p>
          <Button
            type="button"
            size="sm"
            onClick={() => void query.refetch({ cancelRefetch: false })}
          >
            再試行
          </Button>
        </div>
      ) : null}
      {query.isSuccess && !query.isFetching && sessions.length === 0 ? (
        <p className={styles.compactList_notice}>
          該当するセッションはありません
        </p>
      ) : null}
    </section>
  );
};

export type { SessionCompactGroupProps };
