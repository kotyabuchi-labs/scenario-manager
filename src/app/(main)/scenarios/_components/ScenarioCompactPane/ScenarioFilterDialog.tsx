'use client';

import { FilterDialog } from '@/components/blocks/FilterDialog';
import { FilterPanel } from '@/components/blocks/FilterPanel';

import type { ReactNode } from 'react';
import type {
  SystemItem,
  TagItem,
  UseFilterDraftReturn,
} from '@/components/blocks/FilterPanel';
import type { ScenarioCategoryCounts } from '../../interface';

type ScenarioFilterDialogProps = {
  systems: SystemItem[];
  tags: TagItem[];
  draftState: UseFilterDraftReturn;
  /** 確定済みの条件での件数 */
  totalCount: number;
  queryLengthAlert: ReactNode;
  categoryCounts?: ScenarioCategoryCounts;
  onRequireLogin?: () => void;
  /** 適用して閉じる */
  onApply: () => void;
};

/**
 * ScenarioFilterDialog - 左ペインの上に重ねて開く絞り込みパネル
 *
 * 枠は共通の FilterDialog。Dialog.Root と Trigger は親（ScenarioCompactPane）が持つ。
 * Escape と閉じるボタンで閉じ（外側を押しても閉じない）、閉じるとトリガーへフォーカスを戻す（Ark 既定）。
 */
export const ScenarioFilterDialog = ({
  systems,
  tags,
  draftState,
  totalCount,
  queryLengthAlert,
  categoryCounts,
  onRequireLogin,
  onApply,
}: ScenarioFilterDialogProps) => {
  return (
    <FilterDialog
      totalCount={totalCount}
      isDirty={draftState.isDirty}
      feedback={queryLengthAlert}
      onReset={draftState.clearAll}
      onApply={onApply}
    >
      <FilterPanel
        variant="sidebar"
        systems={systems}
        tags={tags}
        filterState={draftState}
        showClear={false}
        {...(categoryCounts ? { categoryCounts } : {})}
        {...(onRequireLogin ? { onRequireLogin } : {})}
      />
    </FilterDialog>
  );
};
