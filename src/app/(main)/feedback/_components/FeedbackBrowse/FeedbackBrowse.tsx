'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Plus, Trash } from '@phosphor-icons/react/ssr';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useSetAtom } from 'jotai';
import { usePathname } from 'next/navigation';
import { useQueryStates } from 'nuqs';
import { isNil } from 'ramda';

import { SessionLoadMore } from '../../../sessions/_components/SessionLoadMore/SessionLoadMore';
import {
  feedbackListKey,
  feedbackListQueryOptions,
} from '../../feedbackQueries';
import { buildFeedbackDetailHref } from '../../feedbackSearchUrl';
import {
  DEFAULT_FEEDBACK_FILTERS,
  getActiveFeedbackFilterCount,
  searchParamsParsers,
  serializeFeedbackSearchParams,
} from '../../searchParams';
import { FeedbackCard } from '../FeedbackCard';
import { FeedbackCompactList } from '../FeedbackCompactList';
import { FEEDBACK_SORT_LABELS } from '../FeedbackCompactList/filterSummary';
import { FeedbackFilters } from '../FeedbackFilters';
import { FeedbackListSkeleton } from '../FeedbackListSkeleton';
import { FEEDBACK_PAGE_HEADING } from './feedbackPageHeading';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
  browseLayout,
  browseSideColumn,
} from '@/components/blocks/BrowsePanel';
import { FilterSheet } from '@/components/blocks/FilterSheet';
import { SearchField } from '@/components/blocks/SearchField';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';
import { RetryButton } from '@/components/elements/retry-button';
import { ToggleGroup } from '@/components/elements/toggle-group/toggle-group';
import { getRetryState } from '@/lib/queryRetry';
import { setFeedbackPostOpenAtom } from '@/store/feedbackPost';

import type { FeedbackCounts } from '../../interface';

const SORT_OPTIONS = (['votes', 'newest', 'comments'] as const).map(
  (value) => ({
    value,
    item: FEEDBACK_SORT_LABELS[value],
    label: FEEDBACK_SORT_LABELS[value],
  }),
);

type FeedbackBrowseProps = {
  viewerId: string | null;
  isModerator: boolean;
  counts: FeedbackCounts | null;
  fetcher?: typeof fetch;
};

/** フィードバックの一覧と URL に同期した絞り込みを表示する。 */
export const FeedbackBrowse = ({
  viewerId,
  isModerator,
  counts,
  fetcher,
}: FeedbackBrowseProps) => {
  const headingId = useId();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { isDetailOpen, isListVisible, isWide } = useTwoPaneState();
  const wasDetailOpen = useRef(isDetailOpen);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const setIsFeedbackPostOpen = useSetAtom(setFeedbackPostOpenAtom);
  const [params, setParams] = useQueryStates(searchParamsParsers, {
    history: 'push',
    shallow: true,
    scroll: false,
  });
  // 検索欄の入力中の語。Enter で URL に反映し、URL が変わったら（戻る・条件のクリア）そろえる
  const [keyword, setKeyword] = useState(params.q);
  const [committedKeyword, setCommittedKeyword] = useState(params.q);
  if (committedKeyword !== params.q) {
    setCommittedKeyword(params.q);
    setKeyword(params.q);
  }
  const {
    data,
    isFetching,
    isPending,
    isError,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    refetch,
    isPlaceholderData,
    errorUpdateCount,
  } = useInfiniteQuery({
    ...feedbackListQueryOptions(viewerId, params, fetcher),
    enabled: isListVisible,
  });

  useEffect(() => {
    if (wasDetailOpen.current && !isDetailOpen) {
      // 詳細でのコメントや編集を、表示済みの一覧に反映する。
      void queryClient.invalidateQueries({ queryKey: feedbackListKey });
    }
    wasDetailOpen.current = isDetailOpen;
  }, [isDetailOpen, queryClient]);

  const canUseSheet = !isDetailOpen && isWide !== true;
  if (!canUseSheet && isSheetOpen) setIsSheetOpen(false);

  if (!isListVisible) return null;

  const listQuery = serializeFeedbackSearchParams(params);
  const feedbacks = data?.pages.flatMap((page) => page.feedbacks) ?? [];
  const isLoading = isFetching || isPending;
  const hasData = !isNil(data);
  const { hasError, isRetrying } = getRetryState({
    data,
    isError,
    isFetching,
    isPlaceholderData,
    errorUpdateCount,
  });
  const isInitialLoading = isLoading && !hasData && !isRetrying;
  const handleLoadMore = () => void fetchNextPage({ cancelRefetch: false });
  const handleRetry = () =>
    void (isFetchNextPageError
      ? fetchNextPage({ cancelRefetch: false })
      : refetch({ cancelRefetch: false }));
  const filters = {
    counts,
    values: params,
    onChange: setParams,
    onClear: () => {
      setKeyword(DEFAULT_FEEDBACK_FILTERS.q);
      void setParams(DEFAULT_FEEDBACK_FILTERS);
    },
  };
  const lastPage = data?.pages.at(-1);
  const totalCount = lastPage?.totalCount;

  if (isDetailOpen) {
    const selectedFeedbackId = pathname?.split('/')[2];
    return (
      <FeedbackCompactList
        feedbacks={feedbacks}
        {...(selectedFeedbackId ? { selectedFeedbackId } : {})}
        listQuery={listQuery}
        filters={filters}
        totalCount={totalCount}
        isLoading={isLoading}
        isInitialLoading={isInitialLoading}
        isLoadingMore={isFetchingNextPage}
        {...(hasNextPage ? { onLoadMore: handleLoadMore } : {})}
        {...(hasError ? { onRetry: handleRetry } : {})}
        isRetrying={isRetrying}
      />
    );
  }

  const activeFilterCount = getActiveFeedbackFilterCount(params);
  const isSettled = !isLoading && !isError;
  const hasNoPosts = counts?.total === 0;

  return (
    <div className={browseLayout}>
      {isWide !== false ? (
        <div className={browseSideColumn}>
          <FeedbackFilters {...filters} />
        </div>
      ) : null}
      <BrowsePanel layout="list" aria-labelledby={headingId}>
        <div className={styles.content}>
          <BrowsePanelHeader
            id={headingId}
            level="h1"
            layout="list"
            {...FEEDBACK_PAGE_HEADING}
            titleAddon={
              <>
                {isNil(totalCount) ? null : (
                  <Badge size="sm" variant="muted" aria-hidden="true">
                    {totalCount}
                  </Badge>
                )}
                <span className={styles.count} aria-live="polite">
                  {isNil(totalCount) ? null : `${totalCount}件`}
                </span>
              </>
            }
          />
          <div className={styles.controls}>
            {canUseSheet ? (
              <div className={styles.narrowOnly}>
                <FilterSheet
                  activeFilterCount={activeFilterCount}
                  totalCount={totalCount ?? 0}
                  open={isSheetOpen}
                  onOpenChange={setIsSheetOpen}
                >
                  <FeedbackFilters {...filters} variant="sheet" />
                </FilterSheet>
              </div>
            ) : null}
            {isModerator ? (
              <LinkButton
                href="/feedback/deletions"
                variant="outline"
                status="secondary"
                size="sm"
              >
                <Trash size={16} aria-hidden="true" />
                削除の記録
              </LinkButton>
            ) : null}
            <ToggleGroup
              aria-label="並び替え"
              className={styles.sort}
              items={SORT_OPTIONS}
              value={params.sort}
              onValueChange={({ value }) => {
                const option = SORT_OPTIONS.find(
                  (item) => item.value === value,
                );
                if (!isNil(option)) void setParams({ sort: option.value });
              }}
            />
          </div>
          <SearchField
            label="フィードバックを検索"
            placeholder="例: 募集の絞り込み"
            value={keyword}
            onChange={setKeyword}
            onSubmit={() => void setParams({ q: keyword.trim() })}
          />
          {hasError ? (
            <div role="alert" className={styles.notice}>
              <p>フィードバックの一覧を取得できませんでした</p>
              <RetryButton onClick={handleRetry} loading={isRetrying} />
            </div>
          ) : null}
          {isInitialLoading ? <FeedbackListSkeleton /> : null}
          {isSettled && feedbacks.length === 0 ? (
            <div className={styles.notice}>
              <h2 className={styles.emptyTitle}>
                {hasNoPosts
                  ? 'まだフィードバックがありません'
                  : '条件に合うフィードバックはありません'}
              </h2>
              <Button
                type="button"
                size="md"
                status="primary"
                onClick={() => setIsFeedbackPostOpen(true)}
              >
                <Plus size={16} aria-hidden="true" />
                フィードバックを送る
              </Button>
            </div>
          ) : null}
          {feedbacks.length > 0 || (hasData && isLoading) ? (
            <div
              className={styles.cards}
              aria-busy={isLoading && !isFetchingNextPage}
            >
              {feedbacks.map((feedback) => (
                <FeedbackCard
                  key={feedback.feedbackId}
                  feedback={feedback}
                  viewerId={lastPage?.userId ?? null}
                  href={buildFeedbackDetailHref(feedback.feedbackId, listQuery)}
                />
              ))}
            </div>
          ) : null}
          {hasNextPage ? (
            <SessionLoadMore
              onClick={handleLoadMore}
              disabled={isLoading}
              isLoading={isFetchingNextPage}
            />
          ) : null}
        </div>
      </BrowsePanel>
    </div>
  );
};
