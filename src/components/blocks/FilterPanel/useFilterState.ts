'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useQueryStates } from 'nuqs';
import { isNotNil } from 'ramda';

import { countActiveFilters, getFilterOptionPatch } from './filterSelection';

import {
  DEFAULT_FILTER,
  type FilterParams,
  filterParsers,
  getEncodedListSearchQuery,
} from '@/app/(main)/scenarios/searchParams';
import { isSearchQueryTooLong } from '@/lib/searchQueryLength';

import type { FilterOptionGroup, FilterOptionState } from './interface';

export type { FilterParams } from '@/app/(main)/scenarios/searchParams';

type FilterStateOptions = {
  onClear?: (next: FilterParams) => void;
  /** nuqs の更新関数内で実行する判定。通知は onValidationResult に渡す。 */
  validateFilter?: (next: FilterParams) => boolean;
  onValidationResult?: (isValid: boolean, current: FilterParams) => void;
};

const validateFilterLength = (next: FilterParams) =>
  !isSearchQueryTooLong(getEncodedListSearchQuery(next));

/**
 * フィルター状態管理フック（即時適用モード）
 * - URLクエリパラメータと同期
 * - 即時適用（分類・チェック）とdebounce適用（スライダー）をサポート
 */
export const useFilterState = ({
  onClear,
  validateFilter = validateFilterLength,
  onValidationResult,
}: FilterStateOptions = {}) => {
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [params, setParams] = useQueryStates(filterParsers, {
    history: 'push',
    scroll: false,
    shallow: true,
  });

  const applyPatch = useCallback(
    (getPatch: (current: FilterParams) => Partial<FilterParams>) => {
      const result: {
        value?: {
          isValid: boolean;
          current: FilterParams;
        };
      } = {};
      // nuqs は更新関数を同期評価し、空のパッチは URL 更新に積まない。
      void setParams((current) => {
        const patch = getPatch(current);
        const isValid = validateFilter({ ...current, ...patch });
        result.value = { isValid, current };
        return isValid ? patch : {};
      });
      if (isNotNil(result.value)) {
        onValidationResult?.(result.value.isValid, result.value.current);
      }
    },
    [onValidationResult, setParams, validateFilter],
  );

  const setOption = useCallback(
    (group: FilterOptionGroup, id: string, state: FilterOptionState) => {
      applyPatch((current) => getFilterOptionPatch(current, group, id, state));
    },
    [applyPatch],
  );

  // 分類の変更
  const setCategory = useCallback(
    (category: FilterParams['is']) => {
      applyPatch((current) => ({
        is: category,
        notIs: current.notIs.filter((value) => value !== category),
      }));
    },
    [applyPatch],
  );

  const cancelPendingRange = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);
  useEffect(() => cancelPendingRange, [cancelPendingRange]);

  // 反映待ちの間に変わった条件や並び替えを含めて判定する。
  const applyPatchRef = useRef(applyPatch);
  useEffect(() => {
    applyPatchRef.current = applyPatch;
  }, [applyPatch]);

  const scheduleRangePatch = useCallback(
    (patch: Partial<FilterParams>) => {
      cancelPendingRange();
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        applyPatchRef.current(() => patch);
      }, 300);
    },
    [cancelPendingRange],
  );

  const setPlayerRange = useCallback(
    (min: number | null, max: number | null) => {
      scheduleRangePatch({ minPlayer: min, maxPlayer: max });
    },
    [scheduleRangePatch],
  );

  const setPlaytimeRange = useCallback(
    (min: number | null, max: number | null) => {
      scheduleRangePatch({ minPlaytime: min, maxPlaytime: max });
    },
    [scheduleRangePatch],
  );

  // 全フィルタークリア
  const clearAll = useCallback(() => {
    // クリア後に保留中の検索が古い条件を再適用しないよう取り消す。
    cancelPendingRange();
    onClear?.(DEFAULT_FILTER);
    void setParams(DEFAULT_FILTER);
  }, [cancelPendingRange, onClear, setParams]);

  return {
    mode: 'immediate' as const,
    params,
    activeFilterCount: countActiveFilters(params),
    // 即時適用
    setOption,
    setCategory,
    // debounce適用
    setPlayerRange,
    setPlaytimeRange,
    // その他
    clearAll,
  };
};

export type UseFilterStateReturn = ReturnType<typeof useFilterState>;
