'use client';

import { useState } from 'react';
import { X } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { SessionLoadMore } from '../../../sessions/_components/SessionLoadMore/SessionLoadMore';
import { SessionPagePanel } from '../../../sessions/_components/SessionPagePanel';
import { RecruitmentCompactList } from '../RecruitmentCompactList';
import { RECRUITMENT_SORT_LABELS } from '../RecruitmentCompactList/filterSummary';
import {
  getRecruitmentFilterChips,
  RecruitmentFilters,
  removeChip,
} from '../RecruitmentFilters';
import { INVALID_SEARCH_MESSAGE } from '../RecruitmentFilters/schema';
import { RecruitmentListSkeleton } from '../RecruitmentListSkeleton';
import { RecruitmentFilterSheet } from './RecruitmentFilterSheet';
import { RECRUITMENT_PAGE_HEADING } from './recruitmentPageHeading';
import * as styles from './styles';
import { useRecruitmentBrowse } from './useRecruitmentBrowse';

import {
  browseLayout,
  browseSideColumn,
} from '@/components/blocks/BrowsePanel';
import { RecruitmentSessionCard } from '@/components/blocks/RecruitmentSessionCard';
import { SearchQueryLengthAlert } from '@/components/blocks/SearchQueryLengthAlert';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { RetryButton } from '@/components/elements/retry-button';
import { ToggleGroup } from '@/components/elements/toggle-group/toggle-group';

import type { Route } from 'next';
import type {
  PublicSortOption,
  ScenarioSystem,
} from '../../../sessions/interface';

type RecruitmentBrowseProps = {
  systems: ScenarioSystem[];
  viewerId?: string | null;
  fetcher?: typeof fetch;
};

const SORT_OPTIONS = (
  ['date_asc', 'created_desc', 'seats_desc'] satisfies PublicSortOption[]
).map((value) => ({
  value,
  item: RECRUITMENT_SORT_LABELS[value],
  label: RECRUITMENT_SORT_LABELS[value],
}));

/** 絞り込みと募集の検索結果を表示する。 */
export const RecruitmentBrowse = ({
  systems,
  viewerId,
  fetcher,
}: RecruitmentBrowseProps) => {
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const {
    values,
    publicSort,
    listQuery,
    queryLengthErrorId,
    clearQueryLengthError,
    data,
    sessions,
    totalCount,
    undatedCount,
    isDetailOpen,
    isListVisible,
    isWide,
    selectedSessionId,
    isFetching,
    isLoading,
    isFetchingNextPage,
    hasError,
    isRetrying,
    isInvalidSearch,
    hasNextPage,
    retry,
    loadMore,
    handleSearch,
    handleSortChange,
    handleReset,
  } = useRecruitmentBrowse(viewerId, fetcher);

  const canUseFilterSheet = !isDetailOpen && isWide !== true;
  if (!canUseFilterSheet && isSheetOpen) setIsSheetOpen(false);

  const filters = {
    systems,
    isLoggedIn: !isNil(viewerId),
    values,
    onChange: handleSearch,
    onClear: handleReset,
  };
  const queryLengthAlert = (
    <SearchQueryLengthAlert failureId={queryLengthErrorId} />
  );
  const hasData = !isNil(data);
  const isInitialLoading = isLoading && !hasData && !isRetrying;
  if (isDetailOpen) {
    return isListVisible ? (
      <RecruitmentCompactList
        sessions={sessions}
        {...(isNil(selectedSessionId) ? {} : { selectedSessionId })}
        listQuery={listQuery}
        filters={filters}
        publicSort={publicSort}
        totalCount={totalCount}
        queryLengthAlert={queryLengthAlert}
        onFilterClose={clearQueryLengthError}
        isLoading={isLoading}
        isInitialLoading={isInitialLoading}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        isInvalidSearch={isInvalidSearch}
        onLoadMore={loadMore}
        {...(hasError ? { onRetry: retry } : {})}
        isRetrying={isRetrying}
      />
    ) : null;
  }

  const chips = getRecruitmentFilterChips(values, systems);
  const isSettled = !isFetching && !hasError && !isInvalidSearch;

  return (
    <div className={browseLayout}>
      {isWide !== false && (
        <div className={browseSideColumn}>
          <RecruitmentFilters {...filters} />
        </div>
      )}
      <SessionPagePanel
        {...RECRUITMENT_PAGE_HEADING}
        headingAction={
          canUseFilterSheet ? (
            <div className={styles.browse_narrowOnly}>
              <RecruitmentFilterSheet
                {...filters}
                activeFilterCount={chips.length}
                totalCount={totalCount}
                open={isSheetOpen}
                onOpenChange={setIsSheetOpen}
                queryLengthAlert={isSheetOpen ? queryLengthAlert : null}
              />
            </div>
          ) : null
        }
      >
        <div className={styles.browse_results}>
          <div className={hasData ? styles.browse_resultHeader : styles.srOnly}>
            <span aria-live="polite" className={styles.browse_count}>
              {hasData ? `${totalCount}件` : null}
            </span>
            {!isNil(totalCount) && totalCount > 0 && (
              <ToggleGroup
                aria-label="並び替え"
                className={styles.browse_sort}
                items={SORT_OPTIONS}
                value={publicSort}
                onValueChange={({ value }) => {
                  const option = SORT_OPTIONS.find(
                    (option) => option.value === value,
                  );
                  if (!isNil(option)) handleSortChange(option.value);
                }}
              />
            )}
          </div>
          {chips.length > 0 && (
            <div className={styles.browse_chips}>
              <span>条件</span>
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  className={styles.browse_chip}
                  aria-label={`${chip.label}の条件を外す`}
                  onClick={() => handleSearch(removeChip(values, chip))}
                >
                  <span>{chip.label}</span>
                  <X size={14} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
          {isSettled && !isNil(undatedCount) && undatedCount > 0 && (
            <p className={styles.browse_undated}>
              日程が未定の募集{undatedCount}件は表示されていません
            </p>
          )}
          {!isSheetOpen && queryLengthAlert}
          {hasError && (
            <div role="alert" className={styles.browse_notice}>
              <p>募集の一覧を取得できませんでした</p>
              <RetryButton onClick={retry} loading={isRetrying} />
            </div>
          )}
          {isInvalidSearch && (
            <p role="alert" className={styles.browse_notice}>
              {INVALID_SEARCH_MESSAGE}
            </p>
          )}
          {isInitialLoading ? <RecruitmentListSkeleton /> : null}
          {hasData && isSettled && sessions.length === 0 && (
            <Card padding="none" className={styles.browse_empty}>
              <h2 className={styles.browse_emptyTitle}>
                条件に合う募集はありません
              </h2>
              {chips.length > 0 && (
                <Button type="button" size="sm" onClick={handleReset}>
                  検索条件をクリア
                </Button>
              )}
            </Card>
          )}
          {(sessions.length > 0 || (hasData && isLoading)) && (
            <div
              className={styles.browse_cards}
              aria-busy={isLoading && !isFetchingNextPage}
            >
              {sessions.map((session) => {
                const detailPath = `/recruitments/${session.gameSessionId}`;
                return (
                  <RecruitmentSessionCard
                    key={session.gameSessionId}
                    session={session}
                    heading="h2"
                    href={`${detailPath}${listQuery}` as Route}
                  />
                );
              })}
            </div>
          )}
          {hasNextPage && (
            <SessionLoadMore
              onClick={loadMore}
              disabled={isFetching}
              isLoading={isFetchingNextPage}
            />
          )}
        </div>
      </SessionPagePanel>
    </div>
  );
};
