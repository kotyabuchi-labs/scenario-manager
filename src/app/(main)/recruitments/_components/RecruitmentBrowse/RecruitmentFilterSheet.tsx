'use client';

import { RecruitmentFilters } from '../RecruitmentFilters';

import { FilterSheet } from '@/components/blocks/FilterSheet';

import type { ReactNode } from 'react';
import type { RecruitmentFiltersProps } from '../RecruitmentFilters';

type RecruitmentFilterSheetProps = Omit<RecruitmentFiltersProps, 'variant'> & {
  activeFilterCount: number;
  totalCount: number | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queryLengthAlert: ReactNode;
};

/** 狭い一覧ペインで即時適用の絞り込みを使い、結果件数を見て一覧に戻る。 */
export const RecruitmentFilterSheet = ({
  activeFilterCount,
  totalCount,
  open,
  onOpenChange,
  queryLengthAlert,
  ...filters
}: RecruitmentFilterSheetProps) => (
  <FilterSheet
    activeFilterCount={activeFilterCount}
    totalCount={totalCount}
    open={open}
    onOpenChange={onOpenChange}
  >
    {queryLengthAlert}
    <RecruitmentFilters {...filters} variant="sheet" />
  </FilterSheet>
);
