'use client';

import { usePathname } from 'next/navigation';

import { buildSessionListHref, getSessionListPath } from '../routeState';

import { TwoPaneShell } from '@/components/blocks/TwoPaneLayout';

import type { PropsWithChildren, ReactNode } from 'react';

type SessionShellProps = PropsWithChildren<{
  basePath: NonNullable<ReturnType<typeof getSessionListPath>>;
  list: ReactNode;
}>;

export const SessionShell = ({
  basePath,
  list,
  children,
}: SessionShellProps) => {
  const pathname = usePathname();
  // このレイアウトでは、ID が不正な URL でも詳細ペインを開く。
  const isDetailRoute = pathname !== basePath;

  return (
    <TwoPaneShell
      listLabel="セッション一覧"
      detailLabel="セッション詳細"
      isDetailRoute={isDetailRoute}
      list={list}
      listReturnPosition={{
        isDetailHref: (path) =>
          (path !== basePath && getSessionListPath(path) === basePath) ||
          (!isDetailRoute &&
            basePath === '/sessions' &&
            path === '/sessions/new'),
        // URL への反映を待たず、カードに載っている最新の条件で一覧の位置を保存する。
        getListUrl: (link) =>
          buildSessionListHref(
            basePath,
            getSessionListPath(link.pathname) === basePath
              ? link.search
              : window.location.search,
          ),
        getScroller: (pane) => {
          const viewport = pane?.querySelector<HTMLElement>(
            '[data-browse-panel="list"] [data-can-scroll-down]',
          );
          return viewport && getComputedStyle(viewport).overflowY === 'auto'
            ? viewport
            : window;
        },
      }}
    >
      {children}
    </TwoPaneShell>
  );
};
