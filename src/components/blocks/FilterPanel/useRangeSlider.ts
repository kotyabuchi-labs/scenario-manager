'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { SliderValueChangeDetails } from '@/components/elements/slider/slider';

type UseRangeSliderOptions = {
  min: number;
  max: number;
  /** 確定済みの下限（null は制限なし） */
  valueMin: number | null;
  /** 確定済みの上限（null は制限なし） */
  valueMax: number | null;
  /** 条件へ反映する。端の値は null（制限なし）で渡す */
  onCommit: (min: number | null, max: number | null) => void;
  /**
   * true のときは操作の確定時（ドラッグ終了・キー操作）にだけ反映する。
   * 即時適用モードで、ドラッグ中に検索が連打されないようにするため
   */
  commitOnEnd: boolean;
};

/**
 * 範囲スライダーの表示値と、条件への反映タイミングを管理する
 * - 表示は操作に合わせて即座に更新する
 * - 確定済みの値が外から変わったとき（クリア・履歴移動）は表示を追従させる
 */
export const useRangeSlider = ({
  min,
  max,
  valueMin,
  valueMax,
  onCommit,
  commitOnEnd,
}: UseRangeSliderOptions) => {
  const [range, setRange] = useState<number[]>([
    valueMin ?? min,
    valueMax ?? max,
  ]);
  // 確定時に最新の表示値を読むため、描画を待たずに参照できる値も持つ
  const rangeRef = useRef(range);

  const updateRange = useCallback((next: number[]) => {
    rangeRef.current = next;
    setRange(next);
  }, []);

  useEffect(() => {
    updateRange([valueMin ?? min, valueMax ?? max]);
  }, [valueMin, valueMax, min, max, updateRange]);

  const commit = (values: number[]) => {
    const lower = values[0] ?? min;
    const upper = values[1] ?? max;
    onCommit(lower === min ? null : lower, upper === max ? null : upper);
  };

  const handleValueChange = (details: SliderValueChangeDetails) => {
    updateRange(details.value);
    if (!commitOnEnd) commit(details.value);
  };

  const handleValueChangeEnd = () => {
    if (commitOnEnd) commit(rangeRef.current);
  };

  /** 表示を制限なしに戻す（反映前の操作が残っていても表示を初期値にする） */
  const reset = () => updateRange([min, max]);

  return {
    range,
    onValueChange: handleValueChange,
    onValueChangeEnd: handleValueChangeEnd,
    reset,
  };
};
