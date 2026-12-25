'use client';

import { useId } from 'react';
import { isNil } from 'ramda';

import { MAX_PLAYERS, MIN_PLAYERS } from '../../playerLimits';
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

import type { ComponentProps } from 'react';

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
    // 「-」だけのように数として読めない入力（NaN）も、未設定として扱う。
    // Number.isFinite は台帳の抽出器が追えないので使わない。
    const isNumber = Math.abs(valueAsNumber) <= Number.MAX_VALUE;
    if (value === '' || !isNumber) return null;
    const roundedValue = Math.round(valueAsNumber);
    return isPlaytime ? hoursToMinutes(roundedValue) : roundedValue;
  };

  const minInputValue = formatValue(minValue);
  const maxInputValue = formatValue(maxValue);

  return (
    <FormField label={label}>
      <div className={styles.rangeInputs}>
        <NumberInput
          aria-label={`最小${inputLabel}`}
          size="form"
          focusStyle="field"
          inputMode="numeric"
          min={min}
          max={max}
          invalid={Boolean(minError?.message)}
          aria-describedby={minError?.message ? minErrorId : undefined}
          value={minInputValue}
          // 空欄はフォーカスアウト後も未設定として扱う。
          clampValueOnBlur={minInputValue !== ''}
          onValueChange={({ value, valueAsNumber }) =>
            onMinChange(parseValue(value, valueAsNumber))
          }
        />
        <span aria-hidden="true">〜</span>
        <NumberInput
          aria-label={`最大${inputLabel}`}
          size="form"
          focusStyle="field"
          inputMode="numeric"
          min={min}
          max={max}
          invalid={Boolean(maxError?.message)}
          aria-describedby={maxError?.message ? maxErrorId : undefined}
          value={maxInputValue}
          clampValueOnBlur={maxInputValue !== ''}
          onValueChange={({ value, valueAsNumber }) =>
            onMaxChange(parseValue(value, valueAsNumber))
          }
        />
        <span aria-hidden="true">{unit}</span>
      </div>
      <FieldError id={minErrorId} error={minError} />
      <FieldError id={maxErrorId} error={maxError} />
    </FormField>
  );
};
