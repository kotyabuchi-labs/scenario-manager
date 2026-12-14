'use client';

import { isNil } from 'ramda';

import { ROLE_OPTIONS, STATUS_OPTIONS } from './constants';
import * as styles from './styles';

import { BrowseFilterClearButton } from '@/components/blocks/BrowsePanel';
import { Checkbox } from '@/components/elements/checkbox';

import type {
  HistoryOverview,
  RoleFilterValue,
  StatusFilterValue,
} from '../../../interface';

type HistoryFiltersValue = {
  roles: RoleFilterValue[];
  statuses: StatusFilterValue[];
  systems: string[];
};

type HistoryFiltersProps = {
  value: HistoryFiltersValue;
  facets?: HistoryOverview['facets'];
  onChange: (next: HistoryFiltersValue) => void;
  variant?: 'panel' | 'sheet';
};

const getFilterChoices = <Value extends string>(
  options: readonly {
    value: Value;
    label: string;
    count: number | undefined;
  }[],
  selectedValues: readonly Value[],
  onChange: (next: Value[]) => void,
) => {
  const selected = new Set(selectedValues);

  return options.map((option) => ({
    ...option,
    isChecked: selected.has(option.value),
    handleCheck: (isChecked: boolean) => {
      const next = options
        .filter(({ value }) =>
          value === option.value ? isChecked : selected.has(value),
        )
        .map(({ value }) => value);
      onChange(next);
    },
  }));
};

/** 過去のセッションの絞り込み条件と、絞り込み前の件数を表示する。 */
export const HistoryFilters = ({
  value,
  facets,
  onChange,
  variant = 'panel',
}: HistoryFiltersProps) => {
  const hasFilters =
    value.roles.length > 0 ||
    value.statuses.length > 0 ||
    value.systems.length > 0;

  const groups = [
    {
      label: '役割',
      choices: getFilterChoices(
        ROLE_OPTIONS.map((option) => ({
          ...option,
          count: facets?.roles[option.value],
        })),
        value.roles,
        (roles) => onChange({ ...value, roles }),
      ),
    },
    {
      label: '状態',
      choices: getFilterChoices(
        STATUS_OPTIONS.map((option) => ({
          ...option,
          count: facets?.statuses[option.value],
        })),
        value.statuses,
        (statuses) => onChange({ ...value, statuses }),
      ),
    },
  ];

  const systemGroup = isNil(facets)
    ? []
    : [
        {
          label: 'システム',
          choices: getFilterChoices(
            facets.systems.map(({ systemId, name, count }) => ({
              value: systemId,
              label: name,
              count,
            })),
            value.systems,
            (systems) => onChange({ ...value, systems }),
          ),
        },
      ];

  return (
    <div className={styles.historyFilters_stack({ variant })}>
      {hasFilters && (
        <div className={styles.historyFilters_actions}>
          <BrowseFilterClearButton
            label="条件をクリア"
            onClick={() => onChange({ roles: [], statuses: [], systems: [] })}
          />
        </div>
      )}
      {[...groups, ...systemGroup].map(({ label, choices }) => (
        <fieldset key={label} className={styles.historyFilters_fieldset}>
          <legend className={styles.historyFilters_legend}>{label}</legend>
          {choices.map(
            ({
              value: option,
              label: choiceLabel,
              count,
              isChecked,
              handleCheck,
            }) => (
              <Checkbox
                key={option}
                checked={isChecked}
                variant="list"
                onCheckedChange={({ checked }) => handleCheck(checked === true)}
              >
                <span className={styles.historyFilters_choiceLabel}>
                  <span>{choiceLabel}</span>
                  {!isNil(count) && (
                    <>
                      <span className={styles.historyFilters_srOnly}>
                        {` ${count}件`}
                      </span>
                      <span
                        className={styles.historyFilters_count}
                        aria-hidden="true"
                      >
                        {count}
                      </span>
                    </>
                  )}
                </span>
              </Checkbox>
            ),
          )}
        </fieldset>
      ))}
    </div>
  );
};

export type { HistoryFiltersProps, HistoryFiltersValue };
