'use client';

import { usePathname } from 'next/navigation';

import { buildFeedbackIndexHref } from '../feedbackSearchUrl';

import { TwoPaneShell } from '@/components/blocks/TwoPaneLayout';

import type { PropsWithChildren, ReactNode } from 'react';

/** 一覧を保持したまま、フィードバック詳細を右のペインに表示する。 */
export const FeedbackShell = ({
  list,
  children,
}: PropsWithChildren<{ list: ReactNode }>) => {
  const pathname = usePathname();

  return (
    <TwoPaneShell
      listLabel="フィードバック一覧"
      detailLabel="フィードバック詳細"
      isDetailRoute={pathname !== '/feedback'}
      list={list}
      listReturnPosition={{
        isDetailHref: (path) => path.startsWith('/feedback/'),
        getListUrl: (link) => buildFeedbackIndexHref(link.search),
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
