'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Dialog } from '@ark-ui/react/dialog';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { SessionLoadMore } from '../../../sessions/_components/SessionLoadMore/SessionLoadMore';
import { buildSessionListHref } from '../../../sessions/routeState';
import { getRecruitmentFilterChips } from '../RecruitmentFilters/activeFilters';
import { INVALID_SEARCH_MESSAGE } from '../RecruitmentFilters/schema';
import { RecruitmentListSkeleton } from '../RecruitmentListSkeleton';
import { formatFilterSummary } from './filterSummary';
import { RecruitmentCompactRow } from './RecruitmentCompactRow';
import { RecruitmentFilterDialog } from './RecruitmentFilterDialog';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
  browseCompactBackLink,
} from '@/components/blocks/BrowsePanel';
import { FilterDialogTrigger } from '@/components/blocks/FilterDialog';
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
  filters: Pick<
    RecruitmentFiltersProps,
    'systems' | 'isLoggedIn' | 'values' | 'onChange'
  >;
  publicSort: PublicSortOption;
  /** まだ取得できていないときは undefined */
  totalCount: number | undefined;
  queryLengthAlert?: ReactNode;
  /** 絞り込みを閉じたときに呼ぶ（適用しなかった条件のエラーを消す） */
  onFilterClose?: () => void;
  isLoading?: boolean;
  isInitialLoading?: boolean;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  /** 検索条件が受け付けられなかったか。取り直しても直らないので再試行は出さない */
  isInvalidSearch?: boolean;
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
  onFilterClose,
  isLoading = false,
  isInitialLoading = false,
  hasMore = false,
  isLoadingMore = false,
  isInvalidSearch = false,
  onLoadMore,
  onRetry,
  isRetrying = false,
}: RecruitmentCompactListProps) => {
  const titleId = useId();
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const selectedRowRef = useRef<HTMLAnchorElement>(null);
  const visibleSelectedId = sessions.find(
    (session) => session.gameSessionId === selectedSessionId,
  )?.gameSessionId;
  const { values, systems, isLoggedIn, onChange } = filters;
  const activeFilterCount = getRecruitmentFilterChips(values, systems).length;

  // 取得後に選択中の行が表示されたときや、別の詳細に切り替えたときに追従する。
  useEffect(() => {
    if (isNil(visibleSelectedId)) return;
    selectedRowRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [visibleSelectedId]);

  const handleFilterOpenChange = (open: boolean) => {
    setIsFilterOpen(open);
    if (!open) onFilterClose?.();
  };

  return (
    <Dialog.Root
      open={isFilterOpen}
      onOpenChange={({ open }) => handleFilterOpenChange(open)}
      modal={false}
      finalFocusEl={() => filterTriggerRef.current}
    >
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
                isNil(totalCount) ? null : (
                  <Badge size="sm" variant="muted">
                    {totalCount}
                    <span className={styles.srOnly}>件</span>
                  </Badge>
                )
              }
              actions={
                <FilterDialogTrigger
                  ref={filterTriggerRef}
                  activeFilterCount={activeFilterCount}
                />
              }
              summary={formatFilterSummary(values, systems, publicSort)}
            />
            {isFilterOpen ? null : queryLengthAlert}
          </>
        }
        overlay={
          isFilterOpen ? (
            <RecruitmentFilterDialog
              systems={systems}
              isLoggedIn={isLoggedIn}
              values={values}
              totalCount={totalCount}
              queryLengthAlert={queryLengthAlert}
              onApply={(next) => {
                if (onChange(next)) handleFilterOpenChange(false);
              }}
              onClose={() => handleFilterOpenChange(false)}
            />
          ) : null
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
        {isInvalidSearch ? (
          <p role="alert" className={styles.compactList_notice}>
            {INVALID_SEARCH_MESSAGE}
          </p>
        ) : null}
        {!isLoading && !onRetry && !isInvalidSearch && sessions.length === 0 ? (
          <p className={styles.compactList_notice}>
            条件に合う募集はありません
          </p>
        ) : null}
      </BrowsePanel>
    </Dialog.Root>
  );
};
