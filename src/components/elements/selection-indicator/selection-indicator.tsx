'use client';

import { useEffect, useRef } from 'react';
import { isNil } from 'ramda';

import { followSelection } from './followSelection';
import * as styles from './styles';

import type { IndicatorTone } from './styles';

type SelectionIndicatorProps = {
  /** 選択中の面の見た目 */
  tone?: IndicatorTone;
};

/**
 * 親の中で選択中の項目の後ろに面を置き、選択が移ると滑って追いかける。
 *
 * 親には `position: relative` と `isolation: isolate`（`styles.host`）が要る。
 * 面を置けたら親に `data-indicator="ready"` を付けるので、項目側はその間だけ自分の面を消す。
 */
export const SelectionIndicator = ({
  tone = 'card',
}: SelectionIndicatorProps) => {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const indicator = ref.current;
    const host = indicator?.parentElement;
    if (isNil(indicator) || isNil(host)) return;
    return followSelection(host, indicator);
  }, []);

  return (
    <span
      ref={ref}
      className={styles.indicator({ tone })}
      data-visible="false"
      aria-hidden="true"
    />
  );
};

export type { SelectionIndicatorProps };
