'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { SessionLoadMore } from '../../../sessions/_components/SessionLoadMore/SessionLoadMore';
import { buildSessionListHref } from '../../../sessions/routeState';
import { RecruitmentFilterSheet } from '../RecruitmentBrowse/RecruitmentFilterSheet';
import { getRecruitmentFilterChips } from '../RecruitmentFilters/activeFilters';
import { RecruitmentListSkeleton } from '../RecruitmentListSkeleton';
import { formatFilterSummary } from './filterSummary';
import { RecruitmentCompactRow } from './RecruitmentCompactRow';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
  browseCompactBackLink,
} from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { RetryButton } from '@/components/elements/retry-button';
import { underlineLabel } from '@/styles/interaction';

import type { ReactNode } from 'react';
import type {
  PublicSession,
  PublicSortOption,
} from '../../../sessions/interface';
import type { RecruitmentFiltersProps } from '../RecruitmentFilters';

type RecruitmentCompactListProps = {
  sessions: PublicSession[];
  selectedSessionId?: string;
  listQuery: string;
  filters: Omit<RecruitmentFiltersProps, 'variant'>;
  publicSort: PublicSortOption;
  totalCount: number;
  queryLengthAlert?: ReactNode;
  isLoading?: boolean;
  isInitialLoading?: boolean;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  onRetry?: () => void;
  isRetrying?: boolean;
};

export const RecruitmentCompactList = ({
  sessions,
  selectedSessionId,
  listQuery,
  filters,
  publicSort,
  totalCount,
  queryLengthAlert,
  isLoading = false,
  isInitialLoading = false,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  onRetry,
  isRetrying = false,
}: RecruitmentCompactListProps) => {
  const titleId = useId();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const selectedRowRef = useRef<HTMLAnchorElement>(null);
  const visibleSelectedId = sessions.find(
    (session) => session.gameSessionId === selectedSessionId,
  )?.gameSessionId;
  const { values, systems } = filters;
  const activeFilterCount = getRecruitmentFilterChips(values, systems).length;

  // 取得後に選択中の行が表示されたときや、別の詳細に切り替えたときに追従する。
  useEffect(() => {
    if (isNil(visibleSelectedId)) return;
    selectedRowRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [visibleSelectedId]);

  return (
    <BrowsePanel
      as="nav"
      layout="compact"
      aria-labelledby={titleId}
      fixedHeader={
        <>
          <BrowsePanelHeader
            id={titleId}
            title="募集"
            layout="compact"
            backLink={
              <Link
                href={buildSessionListHref('/recruitments', listQuery)}
                className={browseCompactBackLink}
              >
                <ArrowLeft size={18} aria-hidden="true" />
                <span className={underlineLabel}>一覧に戻る</span>
              </Link>
            }
            titleAddon={
              <Badge size="sm" variant="muted">
                {totalCount}
                <span className={styles.srOnly}>件</span>
              </Badge>
            }
            actions={
              <RecruitmentFilterSheet
                {...filters}
                activeFilterCount={activeFilterCount}
                totalCount={totalCount}
                open={isSheetOpen}
                onOpenChange={setIsSheetOpen}
                queryLengthAlert={isSheetOpen ? queryLengthAlert : null}
              />
            }
            summary={formatFilterSummary(values, systems, publicSort)}
          />
          {isSheetOpen ? null : queryLengthAlert}
        </>
      }
    >
      {isInitialLoading ? (
        <RecruitmentListSkeleton compact />
      ) : sessions.length > 0 || isLoading ? (
        <ul
          className={styles.compactList_rows}
          aria-busy={isLoading && !isLoadingMore}
        >
          {sessions.map((session) => {
            const isSelected = session.gameSessionId === selectedSessionId;
            return (
              <li key={session.gameSessionId}>
                <RecruitmentCompactRow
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
      {hasMore && onLoadMore ? (
        <SessionLoadMore
          onClick={onLoadMore}
          disabled={isLoading}
          isLoading={isLoadingMore}
        />
      ) : null}
      {onRetry ? (
        <div role="alert" className={styles.compactList_notice}>
          <p>募集の一覧を取得できませんでした。もう一度お試しください。</p>
          <RetryButton onClick={onRetry} loading={isRetrying} />
        </div>
      ) : null}
      {!isLoading && !onRetry && sessions.length === 0 ? (
        <p className={styles.compactList_notice}>条件に合う募集はありません</p>
      ) : null}
    </BrowsePanel>
  );
};
