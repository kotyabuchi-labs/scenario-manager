'use client';

import { createContext, useContext, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';

import { useTwoPaneWidth } from './useTwoPaneWidth';

import type { PropsWithChildren, RefObject } from 'react';

// styles.ts の two-pane-shell コンテナクエリと同じ境界幅を使う。
const TWO_PANE_MIN_WIDTH = 1072;

type TwoPaneState = {
  isDetailOpen: boolean;
  isListVisible: boolean;
  openedInApp: boolean;
  /** シェルの計測が済むまではコンテナクエリで表示を切り替える。 */
  isWide?: boolean | null;
};

type TwoPaneStateProviderProps = PropsWithChildren<{
  isDetailRoute: boolean;
  shellRef: RefObject<HTMLElement | null>;
}>;

export const TwoPaneStateContext = createContext<TwoPaneState>({
  isDetailOpen: false,
  isListVisible: true,
  openedInApp: false,
});

/** ルートとシェルの幅から、2ペインの表示状態を共有する。 */
export const TwoPaneStateProvider = ({
  isDetailRoute,
  shellRef,
  children,
}: TwoPaneStateProviderProps) => {
  const pathname = usePathname();
  const isWide = useTwoPaneWidth(shellRef, TWO_PANE_MIN_WIDTH);
  const [navigation, setNavigation] = useState({
    pathname,
    openedInApp: false,
  });
  if (navigation.pathname !== pathname) {
    setNavigation({ pathname, openedInApp: true });
  }

  const isListVisible = !isDetailRoute || isWide === true;
  const { openedInApp } = navigation;
  const state = useMemo(
    () => ({ isDetailOpen: isDetailRoute, isListVisible, openedInApp, isWide }),
    [isDetailRoute, isListVisible, openedInApp, isWide],
  );

  return (
    <TwoPaneStateContext.Provider value={state}>
      {children}
    </TwoPaneStateContext.Provider>
  );
};

/** 外枠が共有する2ペインの状態を読む。外枠がなければ初期状態を返す。 */
export const useTwoPaneState = () => useContext(TwoPaneStateContext);
