'use client';

import { useState } from 'react';
import { CaretDown, CaretUp } from '@phosphor-icons/react/ssr';

import { FilterOptionCheckbox } from './FilterOptionCheckbox';
import * as styles from './styles';

import { underlineLabel } from '@/styles/interaction';

import type { FilterOption, FilterOptionState } from './interface';

type FilterCheckboxListProps = {
  /** グループ名（fieldset の legend） */
  legend: string;
  options: FilterOption[];
  includedIds: string[];
  excludedIds: string[];
  onChange: (id: string, state: FilterOptionState) => void;
  /** 折りたたみ時に表示する件数 */
  initialShowCount: number;
};

/**
 * 選択肢を3状態のチェックボックスの縦リストで並べる。
 * 行のホバーで地を明るくし、名前に下線を出す。
 */
export const FilterCheckboxList = ({
  legend,
  options,
  includedIds,
  excludedIds,
  onChange,
  initialShowCount,
}: FilterCheckboxListProps) => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (options.length === 0) return null;

  const included = new Set(includedIds);
  const excluded = new Set(excludedIds);
  const collapsedOptions = options.filter(
    ({ id }, index) =>
      index < initialShowCount || included.has(id) || excluded.has(id),
  );
  const visibleOptions = isExpanded ? options : collapsedOptions;
  const hiddenCount = options.length - collapsedOptions.length;

  return (
    <fieldset className={styles.checkboxList}>
      <legend className={styles.checkboxList_legend}>{legend}</legend>
      {visibleOptions.map((option) => (
        <FilterOptionCheckbox
          key={option.id}
          name={option.name}
          state={
            included.has(option.id)
              ? 'include'
              : excluded.has(option.id)
                ? 'exclude'
                : 'none'
          }
          onChange={(state) => {
            // 検索欄で指定された末尾の行を解除しても、操作中のフォーカスを保つ。
            if (options.indexOf(option) >= initialShowCount)
              setIsExpanded(true);
            onChange(option.id, state);
          }}
        />
      ))}
      {(hiddenCount > 0 || isExpanded) && (
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
          className={styles.checkboxList_moreButtonClassName}
        >
          {isExpanded ? (
            <CaretUp size={12} aria-hidden="true" />
          ) : (
            <CaretDown size={12} aria-hidden="true" />
          )}
          <span className={underlineLabel}>
            {isExpanded ? '閉じる' : `他${hiddenCount}件を表示`}
          </span>
        </button>
      )}
    </fieldset>
  );
};
