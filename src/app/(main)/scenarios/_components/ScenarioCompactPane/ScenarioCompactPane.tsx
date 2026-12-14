'use client';

import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@ark-ui/react/dialog';
import {
  ArrowLeft,
  CaretDown,
  FadersHorizontal,
  Minus,
  X,
} from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { requiresCategoryLogin } from '../../searchParams';
import { formatCommittedSearchQuery } from '../../searchQuery';
import { ScenarioKeywordSearch } from '../ScenarioListPanel/ScenarioKeywordSearch';
import { getActiveFilterChips } from './activeFilters';
import { ScenarioFilterDialog } from './ScenarioFilterDialog';
import { ScenarioListRow } from './ScenarioListRow';
import * as styles from './styles';

import {
  BrowseCompactRowContent,
  BrowsePanel,
  BrowsePanelHeader,
  browseCompactBackLink,
  browseCompactRow,
} from '@/components/blocks/BrowsePanel';
import { SearchQueryLengthAlert } from '@/components/blocks/SearchQueryLengthAlert';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';
import { underlineLabel } from '@/styles/interaction';

import type { Route } from 'next';
import type { ReactNode } from 'react';
import type {
  SystemItem,
  TagItem,
  UseFilterDraftReturn,
} from '@/components/blocks/FilterPanel';
import type {
  ScenarioCategoryCounts,
  ScenarioWithRelations,
} from '../../interface';
import type { UseSearchQueryTextReturn } from '../useSearchQueryText';

export type ScenarioCompactPaneProps = {
  systems: SystemItem[];
  tags: TagItem[];
  draftState: UseFilterDraftReturn;
  searchQueryText: UseSearchQueryTextReturn;
  scenarios: ScenarioWithRelations[];
  totalCount: number;
  categoryCounts?: ScenarioCategoryCounts;
  /** 詳細を開いているシナリオ（行を aria-current にする） */
  selectedScenarioId?: string;
  /** 「一覧に戻る」の遷移先（検索条件付きの一覧URL） */
  listHref: string;
  isLoading?: boolean;
  isFetching?: boolean;
  searchStatus?: ReactNode;
  errorNotice?: ReactNode;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  onResetFilters?: () => void;
  onRequireLogin?: () => void;
  /** 絞り込みパネルの初期展開（Storybook 用） @default false */
  defaultFilterOpen?: boolean;
};

const SKELETON_ROW_COUNT = 6;

/**
 * ScenarioCompactPane - 詳細を開いている間の左ペイン（モック scenario-detail の左ペイン）
 *
 * 「一覧に戻る」＋見出しと件数＋「絞り込み」ボタン＋適用中の条件チップ＋検索欄＋
 * コンパクトな行一覧。「絞り込み」でペインの上に絞り込みパネルを重ねて開く。
 */
export const ScenarioCompactPane = ({
  systems,
  tags,
  draftState,
  searchQueryText,
  scenarios,
  totalCount,
  categoryCounts,
  selectedScenarioId,
  listHref,
  isLoading = false,
  isFetching = isLoading,
  searchStatus,
  errorNotice,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  onResetFilters,
  onRequireLogin,
  defaultFilterOpen = false,
}: ScenarioCompactPaneProps) => {
  const [isFilterOpen, setIsFilterOpen] = useState(defaultFilterOpen);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const chipButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  // チップを外した直後のフォーカス移動先。再描画で条件が変わってから移す
  const pendingFocusRef = useRef<{
    keysBefore: string;
    nextKey: string | null;
  } | null>(null);
  const selectedRowRef = useRef<HTMLAnchorElement>(null);
  // 適用して閉じたときは、閉じる処理でドラフトを巻き戻さない
  const isApplyingRef = useRef(false);

  const chips = getActiveFilterChips(draftState.committed, systems, tags);
  const chipKeys = chips.map((chip) => chip.key).join('|');
  const keyword = draftState.committed.q.trim();
  const keywordSummary = keyword ? `検索語「${keyword}」` : '条件なし';
  const queryLengthAlert = (
    <SearchQueryLengthAlert failureId={draftState.queryLengthErrorId} />
  );
  const requiresLogin = requiresCategoryLogin(
    draftState.committed,
    categoryCounts,
  );

  // 選択中の行が見える位置までスクロールする（別の行を選んだときも追従）
  useEffect(() => {
    if (!selectedScenarioId) return;
    selectedRowRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedScenarioId]);

  const handleOpenChange = ({ open }: { open: boolean }) => {
    if (!open && !isApplyingRef.current) {
      draftState.revert();
    }
    isApplyingRef.current = false;
    setIsFilterOpen(open);
  };

  const handleApply = () => {
    if (!draftState.commit()) return;
    isApplyingRef.current = true;
    searchQueryText.setValue(
      formatCommittedSearchQuery(draftState.params, { systems, tags }),
    );
    handleOpenChange({ open: false });
  };

  const handleRemoveChip = (index: number) => {
    const chip = chips[index];
    if (!chip || !draftState.commitWith(chip.patch)) return;
    // 外したチップの次（末尾なら前）のチップへ、なければ絞り込みボタンへフォーカスを移す
    pendingFocusRef.current = {
      keysBefore: chipKeys,
      nextKey: (chips[index + 1] ?? chips[index - 1])?.key ?? null,
    };
  };

  // チップの一覧が実際に更新されてから、消えたチップに代わるフォーカス先へ移す
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || pending.keysBefore === chipKeys) return;
    pendingFocusRef.current = null;
    const next = pending.nextKey
      ? chipButtonRefs.current.get(pending.nextKey)
      : undefined;
    (next ?? triggerRef.current)?.focus();
  }, [chipKeys]);

  return (
    <Dialog.Root
      open={isFilterOpen}
      onOpenChange={handleOpenChange}
      modal={false}
      finalFocusEl={() => triggerRef.current}
    >
      <BrowsePanel
        layout="compact"
        aria-busy={isFetching && !isLoading && !searchStatus}
        fixedHeader={
          <div className={styles.head}>
            <BrowsePanelHeader
              layout="compact"
              title="シナリオ"
              backLink={
                <Link
                  href={listHref as Route}
                  className={browseCompactBackLink}
                >
                  <ArrowLeft size={18} aria-hidden="true" />
                  <span className={underlineLabel}>一覧に戻る</span>
                </Link>
              }
              titleAddon={
                <>
                  <Badge size="sm" variant="muted">
                    {totalCount}
                    <span className={styles.srOnly}>件</span>
                  </Badge>
                  {searchStatus}
                </>
              }
              actions={
                <Dialog.Trigger asChild>
                  <Button
                    ref={triggerRef}
                    size="sm"
                    variant="subtle"
                    status="secondary"
                    className="group"
                  >
                    <FadersHorizontal size={14} aria-hidden="true" />
                    <span className={underlineLabel}>絞り込み</span>
                    {chips.length > 0 && (
                      <Badge size="sm" variant="muted">
                        {chips.length}
                        <span className={styles.srOnly}>件適用中</span>
                      </Badge>
                    )}
                  </Button>
                </Dialog.Trigger>
              }
              summary={
                chips.length > 0 ? (
                  <ul className={styles.chipList} aria-label="適用中の条件">
                    {chips.map((chip, index) => (
                      <li key={chip.key}>
                        <button
                          ref={(node) => {
                            if (!node) return;
                            chipButtonRefs.current.set(chip.key, node);
                            return () => {
                              chipButtonRefs.current.delete(chip.key);
                            };
                          }}
                          type="button"
                          className={styles.chip({
                            isExcluded: chip.isExcluded ?? false,
                          })}
                          aria-label={`条件「${chip.label}」を外す`}
                          onClick={() => handleRemoveChip(index)}
                        >
                          {chip.isExcluded ? (
                            <Minus size={12} weight="bold" aria-hidden="true" />
                          ) : null}
                          {chip.label}
                          <X size={12} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  keywordSummary
                )
              }
            />

            <ScenarioKeywordSearch
              systems={systems}
              tags={tags}
              value={searchQueryText.value}
              onChange={searchQueryText.setValue}
              onSubmit={searchQueryText.submit}
              unmatched={draftState.committed.unmatched}
              size="sm"
              showSubmitHint={false}
            />
            {isFilterOpen ? null : queryLengthAlert}
          </div>
        }
        overlay={
          <ScenarioFilterDialog
            systems={systems}
            tags={tags}
            draftState={draftState}
            totalCount={totalCount}
            queryLengthAlert={isFilterOpen ? queryLengthAlert : null}
            {...(categoryCounts ? { categoryCounts } : {})}
            {...(onRequireLogin ? { onRequireLogin } : {})}
            onApply={handleApply}
          />
        }
      >
        {isLoading ? (
          <SkeletonStatus label="検索中">
            {Array.from({ length: SKELETON_ROW_COUNT }).map((_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 固定数のスケルトンのためインデックスキーで十分
              <div key={i} className={browseCompactRow}>
                <BrowseCompactRowContent
                  leading={
                    <Skeleton
                      variant="rectangle"
                      width={40}
                      height={40}
                      withA11y={false}
                    />
                  }
                  eyebrow={<Skeleton width={68} height={12} withA11y={false} />}
                  title={<Skeleton width="72%" height={18} withA11y={false} />}
                  summary={<Skeleton width={84} height={14} withA11y={false} />}
                />
              </div>
            ))}
          </SkeletonStatus>
        ) : scenarios.length === 0 && !errorNotice ? (
          <div className={styles.empty}>
            <span>条件に一致するシナリオが見つかりませんでした</span>
            {requiresLogin && (
              <span>ログインするとお気に入りやプレイ記録で絞り込めます</span>
            )}
            {requiresLogin && (
              <Button
                variant="outline"
                status="secondary"
                size="sm"
                onClick={onRequireLogin}
              >
                ログイン
              </Button>
            )}
            {onResetFilters && (
              <Button
                variant="outline"
                status="secondary"
                size="sm"
                onClick={() => {
                  searchQueryText.setValue('');
                  onResetFilters();
                }}
              >
                条件をリセット
              </Button>
            )}
          </div>
        ) : scenarios.length > 0 ? (
          <ul className={styles.rowList}>
            {scenarios.map((scenario) => {
              const isSelected = scenario.scenarioId === selectedScenarioId;
              return (
                <li key={scenario.scenarioId}>
                  <ScenarioListRow
                    {...(isSelected ? { ref: selectedRowRef } : {})}
                    scenario={scenario}
                    isSelected={isSelected}
                    listHref={listHref}
                  />
                </li>
              );
            })}
          </ul>
        ) : null}
        {errorNotice}

        {hasMore && !isLoading && (
          <div className={styles.loadMore}>
            <Button
              variant="ghost"
              status="secondary"
              size="sm"
              onClick={onLoadMore}
              disabled={isFetching && !isLoadingMore}
              loading={isLoadingMore}
              loadingText="読み込み中..."
            >
              <CaretDown size={14} aria-hidden="true" />
              もっと見る
            </Button>
          </div>
        )}
      </BrowsePanel>
    </Dialog.Root>
  );
};
