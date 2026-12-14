'use client';

import { useId } from 'react';
import { isNil } from 'ramda';

import {
  ALL_STATUSES,
  type FilterParams,
  getActiveFeedbackFilterCount,
} from '../../searchParams';
import { categoryMarker } from '../feedbackCategoryStyles';
import * as styles from './styles';

import {
  BrowseFilterClearButton,
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Checkbox } from '@/components/elements/checkbox';
import { RadioGroup } from '@/components/elements/radio-group';
import { Switch } from '@/components/elements/switch';
import { FeedbackCategories, FeedbackStatuses } from '@/db/enum';

import type { FeedbackCounts } from '../../interface';

type FeedbackFiltersProps = {
  values: FilterParams;
  counts?: FeedbackCounts | null | undefined;
  onChange: (update: Partial<FilterParams>) => void;
  onClear: () => void;
  variant?: 'panel' | 'sheet';
};

const ALL_CATEGORY = { value: 'all', label: 'すべて' } as const;
const CATEGORY_OPTIONS = [ALL_CATEGORY, ...Object.values(FeedbackCategories)];

/** 種類・状態・投稿者の条件を変更するたびに一覧へ反映する。 */
export const FeedbackFilters = ({
  values,
  counts,
  onChange,
  onClear,
  variant = 'panel',
}: FeedbackFiltersProps) => {
  const titleId = useId();
  const categoryLabelId = useId();
  const isSheet = variant === 'sheet';
  const clearButton = getActiveFeedbackFilterCount(values) > 0 && (
    <BrowseFilterClearButton label="条件をクリア" onClick={onClear} />
  );
  const items = CATEGORY_OPTIONS.map(({ value, label }) => ({
    value,
    label,
    leadingVisual: (
      <span className={categoryMarker({ category: value, size: 'md' })} />
    ),
    ...(isNil(counts)
      ? {}
      : {
          count: {
            value: value === 'all' ? counts.total : counts.byCategory[value],
            unit: '件',
          },
        }),
  }));

  const content = (
    <div className={styles.stack}>
      {isSheet ? (
        clearButton && <div className={styles.sheetActions}>{clearButton}</div>
      ) : (
        <BrowsePanelHeader
          id={titleId}
          title="絞り込み"
          actions={clearButton}
        />
      )}
      <div>
        <p id={categoryLabelId} className={styles.legend}>
          種類
        </p>
        <RadioGroup
          aria-labelledby={categoryLabelId}
          variant="list"
          orientation="vertical"
          items={items}
          value={values.category || ALL_CATEGORY.value}
          onValueChange={({ value }) => {
            const option = CATEGORY_OPTIONS.find(
              (item) => item.value === value,
            );
            onChange({
              category:
                isNil(option) || option.value === 'all' ? '' : option.value,
            });
          }}
        />
      </div>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>状態</legend>
        {ALL_STATUSES.map((status) => {
          const count = counts?.byStatus[status];
          return (
            <Checkbox
              key={status}
              checked={values.statuses.includes(status)}
              variant="list"
              onCheckedChange={({ checked }) =>
                onChange({
                  statuses: ALL_STATUSES.filter((value) =>
                    value === status
                      ? checked === true
                      : values.statuses.includes(value),
                  ),
                })
              }
            >
              <span className={styles.statusLabel}>
                <span>{FeedbackStatuses[status].label}</span>
                {!isNil(count) && (
                  <>
                    <span className={styles.srOnly}>{` ${count}件`}</span>
                    <span
                      className={styles.statusCount(status)}
                      aria-hidden="true"
                    >
                      {count}
                    </span>
                  </>
                )}
              </span>
            </Checkbox>
          );
        })}
      </fieldset>
      <Switch
        role="switch"
        checked={values.mine}
        onCheckedChange={({ checked }) => onChange({ mine: checked })}
        className={styles.choice}
      >
        自分の投稿だけ
      </Switch>
    </div>
  );

  return isSheet ? (
    content
  ) : (
    <BrowsePanel aria-labelledby={titleId}>{content}</BrowsePanel>
  );
};

export type { FeedbackFiltersProps };
