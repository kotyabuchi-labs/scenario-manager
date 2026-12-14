'use client';

import { Fragment, useId } from 'react';
import { isNil } from 'ramda';

import {
  hoursToMinutes,
  MAX_PLAYTIME_HOURS,
  MIN_PLAYTIME_HOURS,
  minutesToHours,
} from '../../playtimeUnits';
import * as styles from './styles';

import { FieldError } from '@/components/elements/field-error/field-error';
import { FormField } from '@/components/elements/form-field';
import { NumberInput } from '@/components/elements/number-input';

import type { ComponentProps, ReactNode } from 'react';

const MIN_PLAYERS = 1;
const MAX_PLAYERS = 20;

type RangeError = ComponentProps<typeof FieldError>['error'];

type PlayRangeFieldProps = {
  label: string;
  unit: '人' | '時間';
  minValue?: number | null | undefined;
  maxValue?: number | null | undefined;
  onMinChange: (value: number | null) => void;
  onMaxChange: (value: number | null) => void;
  minError?: RangeError;
  maxError?: RangeError;
  /** 最小・最大ラベルを表示し、入力欄の状態や操作をラベルの横に置く。 */
  renderBoundLabelAside?: (bound: 'min' | 'max', inputId: string) => ReactNode;
};

/** 人数または時間の範囲を入力する。時間の値は分単位で受け渡す。 */
export const PlayRangeField = ({
  label,
  unit,
  minValue,
  maxValue,
  onMinChange,
  onMaxChange,
  minError,
  maxError,
  renderBoundLabelAside,
}: PlayRangeFieldProps) => {
  const errorId = useId();
  const minErrorId = `${errorId}-min`;
  const maxErrorId = `${errorId}-max`;
  const isPlaytime = unit === '時間';
  const inputLabel = isPlaytime ? `${label}（時間）` : label;
  const min = isPlaytime ? MIN_PLAYTIME_HOURS : MIN_PLAYERS;
  const max = isPlaytime ? MAX_PLAYTIME_HOURS : MAX_PLAYERS;

  const formatValue = (value: number | null | undefined) => {
    const displayedValue = isPlaytime ? minutesToHours(value) : value;
    return isNil(displayedValue) ? '' : String(displayedValue);
  };

  const parseValue = (value: string, valueAsNumber: number) => {
    if (value === '' || !Number.isFinite(valueAsNumber)) return null;
    const roundedValue = Math.round(valueAsNumber);
    return isPlaytime ? hoursToMinutes(roundedValue) : roundedValue;
  };

  const bounds = [
    {
      key: 'min',
      label: '最小',
      value: minValue,
      onChange: onMinChange,
      error: minError,
      errorId: minErrorId,
    },
    {
      key: 'max',
      label: '最大',
      value: maxValue,
      onChange: onMaxChange,
      error: maxError,
      errorId: maxErrorId,
    },
  ] as const;
  const hasBoundLabels = !isNil(renderBoundLabelAside);

  return (
    <FormField label={label}>
      <div className={styles.rangeInputs({ boundLabels: hasBoundLabels })}>
        {bounds.map((bound) => {
          const inputId = `${errorId}-${bound.key}-input`;
          const inputValue = formatValue(bound.value);
          const input = (
            <NumberInput
              {...(hasBoundLabels ? { ids: { input: inputId } } : {})}
              aria-label={`${bound.label}${inputLabel}`}
              size="form"
              focusStyle="field"
              inputMode="numeric"
              min={min}
              max={max}
              invalid={Boolean(bound.error?.message)}
              aria-describedby={
                bound.error?.message ? bound.errorId : undefined
              }
              value={inputValue}
              // 空欄はフォーカスアウト後も未設定として扱う。
              clampValueOnBlur={inputValue !== ''}
              onValueChange={({ value, valueAsNumber }) =>
                bound.onChange(parseValue(value, valueAsNumber))
              }
            />
          );

          return (
            <Fragment key={bound.key}>
              {renderBoundLabelAside ? (
                <div className={styles.rangeBound}>
                  <div className={styles.rangeBoundLabel}>
                    <label htmlFor={inputId}>{bound.label}</label>
                    {renderBoundLabelAside(bound.key, inputId)}
                  </div>
                  {input}
                </div>
              ) : (
                input
              )}
              <span aria-hidden="true">
                {bound.key === 'min' ? '〜' : unit}
              </span>
            </Fragment>
          );
        })}
      </div>
      <FieldError id={minErrorId} error={minError} />
      <FieldError id={maxErrorId} error={maxError} />
    </FormField>
  );
};
