'use client';

import { useId } from 'react';
import { Check, Minus } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { underlineLabel } from '@/styles/interaction';

import type { FilterOptionState } from './interface';

const STATE_LABELS = {
  none: '指定なし',
  include: '含む',
  exclude: '除外',
} satisfies Record<FilterOptionState, string>;

const NEXT_STATE_DESCRIPTIONS = {
  none: '押すと含むに切り替わります',
  include: '押すと除外に切り替わります',
  exclude: '押すと条件を解除します',
} satisfies Record<FilterOptionState, string>;

const NEXT_STATE = {
  none: 'include',
  include: 'exclude',
  exclude: 'none',
} as const satisfies Record<FilterOptionState, FilterOptionState>;

type FilterOptionCheckboxProps = {
  name: string;
  state: FilterOptionState;
  onChange: (state: FilterOptionState) => void;
};

/**
 * 絞り込みの指定なし・含む・除外を巡る。
 * Ark Checkbox の indeterminate は部分選択を表すため、除外は名前と札で伝える。
 * ボタンの標準操作で、クリックと Space の両方を同じ処理へ渡す。
 */
export const FilterOptionCheckbox = ({
  name,
  state,
  onChange,
}: FilterOptionCheckboxProps) => {
  const descriptionId = useId();
  const isExcluded = state === 'exclude';
  const isIncluded = state === 'include';
  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: 二値の入力ではなく、標準のボタン操作で3状態を巡る */}
      <button
        type="button"
        role="checkbox"
        aria-checked={isIncluded}
        aria-label={`${name}（${STATE_LABELS[state]}）`}
        aria-describedby={descriptionId}
        className={styles.checkboxRowClassName}
        onClick={() => onChange(NEXT_STATE[state])}
      >
        <span className={styles.checkboxMark({ state })} aria-hidden="true">
          {isIncluded ? <Check weight="bold" /> : null}
          {isExcluded ? <Minus weight="bold" /> : null}
        </span>
        <span className={styles.checkboxName({ isExcluded })}>
          <span className={underlineLabel}>{name}</span>
        </span>
        {isExcluded ? (
          <Badge
            size="xs"
            variant="subtle"
            className={styles.checkboxExclusionBadge}
            aria-hidden="true"
          >
            {STATE_LABELS.exclude}
          </Badge>
        ) : null}
      </button>
      <span id={descriptionId} hidden>
        {NEXT_STATE_DESCRIPTIONS[state]}
      </span>
    </>
  );
};
