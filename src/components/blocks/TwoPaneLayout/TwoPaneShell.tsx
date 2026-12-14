'use client';

import { useRef } from 'react';

import * as styles from './styles';
import { TwoPaneDetailPane } from './TwoPaneDetailPane';
import { TwoPaneStateProvider } from './TwoPaneStateContext';
import { useListReturnPosition } from './useListReturnPosition';

import type { PropsWithChildren, ReactNode } from 'react';

type TwoPaneShellProps = PropsWithChildren<{
  listLabel: string;
  detailLabel: string;
  isDetailRoute: boolean;
  list: ReactNode;
  listReturnPosition: Pick<
    Parameters<typeof useListReturnPosition>[0],
    'isDetailHref' | 'getListUrl'
  > & {
    /** 一覧の位置を保存・復元する要素を、一覧ペインから取得する。 */
    getScroller: (listPane: HTMLElement | null) => HTMLElement | Window;
  };
}>;

/** 一覧を保持したまま詳細を開き、一覧へ戻るときに位置とフォーカスを復元する。 */
export const TwoPaneShell = ({
  listLabel,
  detailLabel,
  isDetailRoute,
  list,
  listReturnPosition: { getScroller, ...listReturnPosition },
  children,
}: TwoPaneShellProps) => {
  const shellRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const handleListClick = useListReturnPosition({
    ...listReturnPosition,
    listRef,
    isListRoute: !isDetailRoute,
    getScroller: () => getScroller(listRef.current),
  });

  return (
    <TwoPaneStateProvider isDetailRoute={isDetailRoute} shellRef={shellRef}>
      <div className={styles.shell} ref={shellRef}>
        <div
          className={`${styles.grid} ${isDetailRoute ? styles.twoPaneGrid : ''}`}
          data-pane-open={isDetailRoute}
        >
          <section
            ref={listRef}
            tabIndex={-1}
            onClickCapture={handleListClick}
            aria-label={listLabel}
            className={`${styles.listPane} ${
              isDetailRoute ? styles.listPaneWithDetail : styles.singleListPane
            }`}
          >
            {list}
          </section>
          <TwoPaneDetailPane label={detailLabel}>{children}</TwoPaneDetailPane>
        </div>
      </div>
    </TwoPaneStateProvider>
  );
};

export type { TwoPaneShellProps };
