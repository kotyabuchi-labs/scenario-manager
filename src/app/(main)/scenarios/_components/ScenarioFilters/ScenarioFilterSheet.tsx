'use client';

import { FilterPanel } from '@/components/blocks/FilterPanel';
import { FilterSheet } from '@/components/blocks/FilterSheet';
import { Button } from '@/components/elements/button/button';

import type { ReactNode } from 'react';
import type { ScenarioFiltersProps } from './ScenarioFilters';

type ScenarioFilterSheetProps = ScenarioFiltersProps & {
  /** 現在の検索結果の件数（閉じるボタンの表記に使う） */
  totalCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queryLengthAlert: ReactNode;
};

/**
 * ScenarioFilterSheet - 常設パネルを置けない幅で使う「絞り込み」ボタン＋シート
 *
 * 中身は常設パネルと同じ FilterPanel（panel バリアント・即時適用）。
 * 操作するたびに背後の一覧へ反映されるので、閉じるボタンは結果を見に戻るだけ。
 */
export const ScenarioFilterSheet = ({
  systems,
  tags,
  filterState,
  canClear,
  onClear,
  resetKey = 0,
  totalCount,
  categoryCounts,
  onRequireLogin,
  open,
  onOpenChange,
  queryLengthAlert,
}: ScenarioFilterSheetProps) => (
  <FilterSheet
    activeFilterCount={filterState.activeFilterCount}
    totalCount={totalCount}
    open={open}
    onOpenChange={onOpenChange}
    footerAction={
      canClear ? (
        <Button
          type="button"
          variant="ghost"
          status="secondary"
          size="md"
          onClick={onClear}
        >
          フィルターをクリア
        </Button>
      ) : null
    }
  >
    {queryLengthAlert}
    <FilterPanel
      key={resetKey}
      variant="panel"
      systems={systems}
      tags={tags}
      filterState={filterState}
      showClear={false}
      categoryCounts={categoryCounts}
      onRequireLogin={onRequireLogin}
    />
  </FilterSheet>
);
