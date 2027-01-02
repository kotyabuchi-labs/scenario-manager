import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { SessionLoadMore } from '../../../sessions/_components/SessionLoadMore/SessionLoadMore';
import { buildFeedbackIndexHref } from '../../feedbackSearchUrl';
import { getActiveFeedbackFilterCount } from '../../searchParams';
import { FeedbackFilters } from '../FeedbackFilters';
import { FeedbackListSkeleton } from '../FeedbackListSkeleton';
import { FeedbackCompactRow } from './FeedbackCompactRow';
import { formatFilterSummary } from './filterSummary';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
  browseCompactBackLink,
  browseCompactRows,
} from '@/components/blocks/BrowsePanel';
import { FilterSheet } from '@/components/blocks/FilterSheet';
import { Badge } from '@/components/elements/badge';
import { RetryButton } from '@/components/elements/retry-button';
import { underlineLabel } from '@/styles/interaction';

import type { FeedbackWithUser } from '../../interface';
import type { FeedbackFiltersProps } from '../FeedbackFilters';

type FeedbackCompactListProps = {
  feedbacks: readonly FeedbackWithUser[];
  selectedFeedbackId?: string;
  listQuery: string;
  filters: Omit<FeedbackFiltersProps, 'values' | 'variant'> & {
    values: Parameters<typeof formatFilterSummary>[0];
  };
  totalCount: number | undefined;
  isLoading?: boolean;
  isInitialLoading?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  onRetry?: () => void;
  isRetrying?: boolean;
};

/** 詳細の横に、一覧と同じ検索結果を縮めて表示する。 */
export const FeedbackCompactList = ({
  feedbacks,
  selectedFeedbackId,
  listQuery,
  filters,
  totalCount,
  isLoading = false,
  isInitialLoading = false,
  isLoadingMore = false,
  onLoadMore,
  onRetry,
  isRetrying = false,
}: FeedbackCompactListProps) => {
  const titleId = useId();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const selectedRowRef = useRef<HTMLAnchorElement>(null);
  const visibleSelectedId = feedbacks.find(
    (feedback) => feedback.feedbackId === selectedFeedbackId,
  )?.feedbackId;

  useEffect(() => {
    if (visibleSelectedId) {
      selectedRowRef.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [visibleSelectedId]);

  return (
    <BrowsePanel
      as="nav"
      layout="compact"
      aria-labelledby={titleId}
      fixedHeader={
        <BrowsePanelHeader
          id={titleId}
          title="フィードバック"
          layout="compact"
          backLink={
            <Link
              href={buildFeedbackIndexHref(listQuery)}
              scroll={false}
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
              activeFilterCount={getActiveFeedbackFilterCount(filters.values)}
              totalCount={totalCount}
              open={isSheetOpen}
              onOpenChange={setIsSheetOpen}
            >
              <FeedbackFilters {...filters} variant="sheet" />
            </FilterSheet>
          }
          summary={formatFilterSummary(filters.values)}
        />
      }
    >
      {isInitialLoading ? (
        <FeedbackListSkeleton compact />
      ) : feedbacks.length > 0 || isLoading ? (
        <ul
          className={browseCompactRows}
          aria-busy={isLoading && !isLoadingMore}
        >
          {feedbacks.map((feedback) => {
            const isSelected = feedback.feedbackId === selectedFeedbackId;
            return (
              <FeedbackCompactRow
                key={feedback.feedbackId}
                feedback={feedback}
                listQuery={listQuery}
                isSelected={isSelected}
                {...(isSelected ? { ref: selectedRowRef } : {})}
              />
            );
          })}
        </ul>
      ) : null}
      {onLoadMore ? (
        <SessionLoadMore
          onClick={onLoadMore}
          disabled={isLoading}
          isLoading={isLoadingMore}
        />
      ) : null}
      {onRetry ? (
        <div role="alert" className={styles.notice}>
          <p>フィードバックの一覧を取得できませんでした</p>
          <RetryButton onClick={onRetry} loading={isRetrying} />
        </div>
      ) : null}
      {!isLoading && !onRetry && feedbacks.length === 0 ? (
        <p className={styles.notice}>条件に合うフィードバックはありません</p>
      ) : null}
    </BrowsePanel>
  );
};
