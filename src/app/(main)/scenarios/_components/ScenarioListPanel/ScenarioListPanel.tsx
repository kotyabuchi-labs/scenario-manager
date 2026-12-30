'use client';

import { useCallback, useId, useState } from 'react';
import { CaretDown } from '@phosphor-icons/react/ssr';

import { getCategoryLoginMessage } from '../../searchParams';
import { ScenarioCompactPane } from '../ScenarioCompactPane';
import { ScenarioFilterSheet, ScenarioFilters } from '../ScenarioFilters';
import { ScenarioList } from '../ScenarioList';
import { useSearchQueryText } from '../useSearchQueryText';
import { ScenarioKeywordSearch } from './ScenarioKeywordSearch';
import { ScenarioResultStatus } from './ScenarioResultStatus';
import * as styles from './styles';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { SearchQueryLengthAlert } from '@/components/blocks/SearchQueryLengthAlert';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { RetryButton } from '@/components/elements/retry-button';
import {
  Select,
  type SelectItem,
  type SelectValueChangeDetails,
} from '@/components/elements/select/select';

import type {
  FilterStateBase,
  SystemItem,
  TagItem,
  UseFilterDraftReturn,
} from '@/components/blocks/FilterPanel';
import type {
  ScenarioCategoryCounts,
  ScenarioListItem,
  SortOption,
} from '../../interface';

// ソートオプションの表示ラベル
const sortSelectItems: SelectItem[] = [
  { value: 'newest', label: '新着順' },
  { value: 'oldest', label: '古い順' },
  { value: 'playtime_asc', label: '短時間順' },
  { value: 'playtime_desc', label: '長時間順' },
];

export type ScenarioListPanelProps = {
  systems: SystemItem[];
  tags: TagItem[];
  /** キーワード入力（Enter で確定）と、compact 時の絞り込みパネル（ドラフト式）に使う */
  draftState: UseFilterDraftReturn;
  /** grid 時の絞り込み（即時適用。useFilterState） */
  filterState: FilterStateBase;
  scenarios: ScenarioListItem[];
  totalCount: number;
  categoryCounts?: ScenarioCategoryCounts | undefined;
  sort: SortOption;
  onSortChange: (sort: SortOption) => void;
  isLoading?: boolean;
  isFetching?: boolean;
  isShowingPreviousData?: boolean;
  /** 今の条件の件数がまだ分からない（最初の取得中・条件を変えた取得に失敗） */
  isCountUnknown?: boolean;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  onRetry?: () => void;
  isRetrying?: boolean;
  /** 一覧は取得でき、お気に入りの状態だけを確認できなかった */
  isFavoriteUnknown?: boolean;
  /** compact 時: 空状態からの「条件をリセット」 */
  onResetFilters?: () => void;
  /** 検索条件を含む現在の一覧URL */
  listHref: string;
  /**
   * 表示形式。詳細を開いている間（2ペイン時）は compact で左ペイン用のコンパクトな行一覧にする
   * @default 'grid'
   */
  variant?: 'grid' | 'compact';
  /** compact 時: 詳細を開いているシナリオ */
  selectedScenarioId?: string;
};

/**
 * ScenarioListPanel - シナリオ一覧
 *
 * grid: 左に常設の「絞り込み」パネル（ScenarioFilters）、右に一覧パネル
 * （見出し＋件数・並び替え・検索欄・カードグリッド）。広いときは両方が別々にスクロールし、
 * それぞれ続きのある端をぼかす（ScrollArea）。幅が足りないときは
 * 絞り込みパネルを隠し、一覧の見出し行の「絞り込み」ボタンからシートで開く。
 * compact: 詳細を開いている間の左ペイン（ScenarioCompactPane）。
 * データ取得は持たず、props で受け取るプレゼンテーショナルコンポーネント。
 */
export const ScenarioListPanel = ({
  systems,
  tags,
  draftState,
  filterState,
  scenarios,
  totalCount,
  categoryCounts,
  sort,
  onSortChange,
  isLoading = false,
  isFetching = isLoading,
  isShowingPreviousData = false,
  isCountUnknown = isLoading,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  onRetry,
  isRetrying = false,
  isFavoriteUnknown = false,
  onResetFilters,
  listHref,
  variant = 'grid',
  selectedScenarioId,
}: ScenarioListPanelProps) => {
  const openAuthPrompt = useAuthPrompt();
  const titleId = useId();
  // クリアのたびに増やし、絞り込みパネルのスライダー表示を作り直す（反映待ちの操作の表示も残さない）
  const [filterResetKey, setFilterResetKey] = useState(0);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const searchQueryText = useSearchQueryText({
    committed: draftState.committed,
    systems,
    tags,
    commitWith: draftState.commitWith,
  });
  const handleRequireLogin = useCallback(() => {
    openAuthPrompt({
      message: 'お気に入りやプレイ記録で絞り込むにはログインが必要です。',
      returnTo: listHref,
    });
  }, [openAuthPrompt, listHref]);
  const loginMessage = getCategoryLoginMessage(
    draftState.committed,
    categoryCounts,
  );
  const queryLengthAlert = (
    <SearchQueryLengthAlert failureId={draftState.queryLengthErrorId} />
  );
  const errorNotice = onRetry ? (
    <div
      role="alert"
      className={styles.errorNotice({ isOverCards: scenarios.length > 0 })}
    >
      <span>
        {isFavoriteUnknown
          ? 'お気に入りの状態を確認できませんでした'
          : 'シナリオの一覧を取得できませんでした'}
      </span>
      <RetryButton
        variant="outline"
        status="secondary"
        onClick={onRetry}
        loading={isRetrying}
      />
    </div>
  ) : null;

  const resultStatus = (
    <ScenarioResultStatus
      totalCount={totalCount}
      conditionKey={listHref}
      isSearching={isShowingPreviousData}
      isCountUnknown={isCountUnknown}
    />
  );

  if (variant === 'compact') {
    return (
      <ScenarioCompactPane
        systems={systems}
        tags={tags}
        draftState={draftState}
        searchQueryText={searchQueryText}
        scenarios={scenarios}
        totalCount={totalCount}
        {...(categoryCounts ? { categoryCounts } : {})}
        isLoading={isLoading}
        isFetching={isFetching}
        resultStatus={resultStatus}
        errorNotice={errorNotice}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        {...(selectedScenarioId ? { selectedScenarioId } : {})}
        listHref={listHref}
        {...(onLoadMore ? { onLoadMore } : {})}
        {...(onResetFilters ? { onResetFilters } : {})}
        onRequireLogin={handleRequireLogin}
      />
    );
  }

  const canClear =
    filterState.activeFilterCount > 0 || searchQueryText.value !== '';

  // 条件とキーワード（確定済み・入力中とも）をまとめて解除する。
  // clearAll は反映待ちのスライダー操作も取り消す
  const handleClear = () => {
    filterState.clearAll();
    searchQueryText.setValue('');
    setFilterResetKey((key) => key + 1);
  };

  const filterProps = {
    systems,
    tags,
    filterState,
    canClear,
    onClear: handleClear,
    resetKey: filterResetKey,
    onRequireLogin: handleRequireLogin,
    ...(categoryCounts ? { categoryCounts } : {}),
  };

  return (
    <div className={styles.container}>
      <div className={styles.layout}>
        <div className={styles.filterColumn}>
          <ScenarioFilters {...filterProps} />
        </div>

        <BrowsePanel layout="list" aria-labelledby={titleId}>
          <div className={styles.panelBody}>
            <BrowsePanelHeader
              id={titleId}
              level="h1"
              layout="list"
              title="シナリオ"
              titleAddon={
                <>
                  <Badge size="sm" variant="muted" aria-hidden="true">
                    {totalCount}
                  </Badge>
                  {isFilterSheetOpen ? null : resultStatus}
                </>
              }
              actions={
                <>
                  <div className={styles.sortSelectWrapper}>
                    <Select
                      items={sortSelectItems}
                      value={[sort]}
                      onValueChange={(
                        details: SelectValueChangeDetails<SelectItem>,
                      ) => onSortChange(details.value[0] as SortOption)}
                      variant="minimal"
                      aria-label="並び替え"
                    />
                  </div>
                  <div className={styles.narrowOnly}>
                    <ScenarioFilterSheet
                      {...filterProps}
                      totalCount={totalCount}
                      open={isFilterSheetOpen}
                      onOpenChange={setIsFilterSheetOpen}
                      // 開いている間、シートの外は読み上げの対象から外れる
                      resultStatus={isFilterSheetOpen ? resultStatus : null}
                      queryLengthAlert={
                        isFilterSheetOpen ? queryLengthAlert : null
                      }
                    />
                  </div>
                </>
              }
            />

            <ScenarioKeywordSearch
              systems={systems}
              tags={tags}
              value={searchQueryText.value}
              onChange={searchQueryText.setValue}
              onSubmit={searchQueryText.submit}
              unmatched={draftState.committed.unmatched}
            />

            {isFilterSheetOpen ? null : queryLengthAlert}

            {(!errorNotice || scenarios.length > 0) && (
              <ScenarioList
                scenarios={scenarios}
                isLoading={isLoading}
                isFetching={isFetching}
                onReset={handleClear}
                loginMessage={loginMessage}
                onRequireLogin={handleRequireLogin}
                listHref={listHref}
              />
            )}
            {errorNotice}

            {hasMore && (
              <div className={styles.loadMoreContainer}>
                <Button
                  variant="outline"
                  status="secondary"
                  size="sm"
                  onClick={onLoadMore}
                  disabled={isFetching && !isLoadingMore}
                  loading={isLoadingMore}
                  loadingText="読み込み中..."
                >
                  <CaretDown size={16} className={styles.loadMoreIcon} />
                  もっと見る
                </Button>
              </div>
            )}
          </div>
        </BrowsePanel>
      </div>
    </div>
  );
};
