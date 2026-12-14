'use client';

import { useLayoutEffect, useState } from 'react';
import { isNil } from 'ramda';

import type { RefObject } from 'react';

/** 要素のコンテンツ幅が境界以上かを返す。最初の計測までは null を返す。 */
export const useTwoPaneWidth = (
  ref: RefObject<HTMLElement | null>,
  minWidth: number,
) => {
  const [isWide, setIsWide] = useState<boolean | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (isNil(element)) return;

    // シェルには余白や枠線がないため、初回もコンテナクエリと同じ幅で判定できる。
    setIsWide(element.getBoundingClientRect().width >= minWidth);
    const observer = new ResizeObserver(([entry]) => {
      if (isNil(entry)) return;
      setIsWide(entry.contentRect.width >= minWidth);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, minWidth]);

  return isWide;
};
