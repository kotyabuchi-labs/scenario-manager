'use client';

import { useId } from 'react';
import { isNil } from 'ramda';

import { SessionGroupNav } from '../../../_components/SessionsSidePanel/SessionGroupNav';
import { HistoryFilters } from '../HistoryFilters';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';

import type { SessionGroupNavProps } from '../../../_components/SessionsSidePanel/SessionGroupNav';
import type { HistoryFiltersProps } from '../HistoryFilters';

type HistorySidePanelProps = {
  groupCounts: NonNullable<SessionGroupNavProps['counts']>;
  filters: HistoryFiltersProps['value'];
  facets?: HistoryFiltersProps['facets'];
  onFiltersChange: HistoryFiltersProps['onChange'];
  onNavigate?: SessionGroupNavProps['onNavigate'];
  variant?: HistoryFiltersProps['variant'];
};

/** 履歴の表示切り替えと絞り込みをパネルまたはシートに置く。 */
export const HistorySidePanel = ({
  groupCounts,
  filters,
  facets,
  onFiltersChange,
  onNavigate,
  variant = 'panel',
}: HistorySidePanelProps) => {
  const titleId = useId();
  const content = (
    <div className={styles.historySidePanel_stack}>
      <div className={styles.historySidePanel_navigation}>
        <BrowsePanelHeader id={titleId} title="表示の切り替え" />
        <SessionGroupNav
          counts={groupCounts}
          {...(isNil(onNavigate) ? {} : { onNavigate })}
        />
      </div>
      <hr className={styles.historySidePanel_divider} />
      <HistoryFilters
        value={filters}
        onChange={onFiltersChange}
        variant={variant}
        {...(isNil(facets) ? {} : { facets })}
      />
    </div>
  );

  return variant === 'sheet' ? (
    content
  ) : (
    <BrowsePanel layout="filter" aria-labelledby={titleId}>
      {content}
    </BrowsePanel>
  );
};

export type { HistorySidePanelProps };
