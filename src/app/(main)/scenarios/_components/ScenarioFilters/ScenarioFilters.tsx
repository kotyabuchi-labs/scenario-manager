'use client';

import { useId } from 'react';

import * as styles from './styles';

import {
  BrowseFilterClearButton,
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { FilterPanel } from '@/components/blocks/FilterPanel';

import type {
  FilterStateBase,
  SystemItem,
  TagItem,
} from '@/components/blocks/FilterPanel';
import type { ScenarioCategoryCounts } from '../../interface';

export type ScenarioFiltersProps = {
  systems: SystemItem[];
  tags: TagItem[];
  /** 即時適用のフィルター状態（useFilterState） */
  filterState: FilterStateBase;
  /** 条件（キーワードを含む）を指定中か。指定中だけクリアを出す */
  canClear: boolean;
  /** 条件とキーワードをすべて解除する */
  onClear: () => void;
  /**
   * 変わるとスライダーなどの表示を確定済みの条件から作り直す。
   * クリア直後、反映待ちだった操作の表示が残らないようにする（呼び出し側がクリアのたびに増やす）
   */
  resetKey?: number;
  /** 分類ごとの件数。指定時だけ分類セクションを表示する */
  categoryCounts?: ScenarioCategoryCounts | undefined;
  /** 個人の分類を利用できないときにログインを促す */
  onRequireLogin?: (() => void) | undefined;
};

/**
 * ScenarioFilters - PC の一覧の左に常設する「絞り込み」パネル
 *
 * 見出し「絞り込み」＋クリア、その下に FilterPanel（panel バリアント:
 * 「条件」カードのレンジスライダー、システム・タグのチェックボックス）を縦に並べる。
 * 常に見えているパネルなので確定ボタンは置かず、操作した時点で一覧へ反映する（即時適用）。
 */
export const ScenarioFilters = ({
  systems,
  tags,
  filterState,
  canClear,
  onClear,
  resetKey = 0,
  categoryCounts,
  onRequireLogin,
}: ScenarioFiltersProps) => {
  const titleId = useId();

  return (
    <BrowsePanel aria-labelledby={titleId}>
      <div className={styles.stack}>
        <BrowsePanelHeader
          id={titleId}
          title="絞り込み"
          actions={
            canClear ? (
              <BrowseFilterClearButton
                label="フィルターをクリア"
                onClick={onClear}
              />
            ) : null
          }
        />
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
      </div>
    </BrowsePanel>
  );
};
