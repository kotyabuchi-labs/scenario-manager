'use client';

import { useId } from 'react';

import * as styles from './styles';

import {
  Slider,
  type SliderValueChangeDetails,
} from '@/components/elements/slider/slider';

type FilterRangeFieldProps = {
  label: string;
  /** 右に太字で出す現在の範囲（例: 2〜4人） */
  valueText: string;
  value: number[];
  min: number;
  max: number;
  onValueChange: (details: SliderValueChangeDetails) => void;
  onValueChangeEnd: () => void;
  /** スクリーンリーダー向けの値の読み上げ */
  formatValue: (value: number) => string;
};

/**
 * 見出し行（ラベル＋現在の範囲）と範囲スライダー（panel 用）。
 * システム・タグの fieldset と同じく、見出しを名前に持つグループにする
 */
export const FilterRangeField = ({
  label,
  valueText,
  value,
  min,
  max,
  onValueChange,
  onValueChangeEnd,
  formatValue,
}: FilterRangeFieldProps) => {
  const labelId = useId();
  return (
    // legend は見出し行の横並び（ラベル＋現在値）に置けないため、aria-labelledby で名前を付ける
    <fieldset aria-labelledby={labelId} className={styles.rangeField}>
      <div className={styles.rangeField_header}>
        <span id={labelId} className={styles.rangeField_label}>
          {label}
        </span>
        <strong className={styles.rangeField_value}>{valueText}</strong>
      </div>
      <Slider
        aria-label={label}
        value={value}
        onValueChange={onValueChange}
        onValueChangeEnd={onValueChangeEnd}
        getAriaValueText={(details) => formatValue(details.value)}
        min={min}
        max={max}
        step={1}
        range
      />
    </fieldset>
  );
};
