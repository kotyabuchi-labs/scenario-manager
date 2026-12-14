'use client';

import { usePathname } from 'next/navigation';
import { isNil } from 'ramda';

import {
  isScenarioDetailRoute,
  SCENARIO_DETAIL_PATH,
  SCENARIO_LIST_PATH,
} from '../routePaths';

import { TwoPaneShell } from '@/components/blocks/TwoPaneLayout';

import type { PropsWithChildren, ReactNode } from 'react';

/** シナリオのルートと一覧の復元設定を共通の2ペインに渡す。 */
export const ScenarioShell = ({
  list,
  children,
}: PropsWithChildren<{ list: ReactNode }>) => {
  const pathname = usePathname();

  return (
    <TwoPaneShell
      listLabel="シナリオ一覧"
      detailLabel="シナリオ詳細"
      isDetailRoute={isScenarioDetailRoute(pathname)}
      list={list}
      listReturnPosition={{
        isDetailHref: (path) => SCENARIO_DETAIL_PATH.test(path),
        getListUrl: (link) => SCENARIO_LIST_PATH + link.search,
        getScroller: (pane) => {
          const viewport = pane?.querySelector<HTMLElement>(
            '[data-browse-panel="list"] [data-can-scroll-down]',
          );
          if (isNil(viewport)) return window;
          return getComputedStyle(viewport).overflowY === 'auto'
            ? viewport
            : window;
        },
      }}
    >
      {children}
    </TwoPaneShell>
  );
};
