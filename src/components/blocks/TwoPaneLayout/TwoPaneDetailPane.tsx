'use client';

import { createContext, useContext, useRef } from 'react';

import * as styles from './styles';
import { useTwoPaneState } from './TwoPaneStateContext';

import { ScrollArea } from '@/components/elements/scroll-area';

import type { PropsWithChildren, RefObject } from 'react';

const TwoPaneDetailScrollerContext =
  createContext<RefObject<HTMLDivElement | null> | null>(null);

/** 詳細の viewport を参照する。ペインの外では null を返す。 */
export const useTwoPaneDetailScroller = () =>
  useContext(TwoPaneDetailScrollerContext);

type TwoPaneDetailPaneProps = PropsWithChildren<{ label: string }>;

/** 詳細を共通のスクロール領域に載せる。 */
export const TwoPaneDetailPane = ({
  label,
  children,
}: TwoPaneDetailPaneProps) => {
  const { isDetailOpen } = useTwoPaneState();
  const viewportRef = useRef<HTMLDivElement>(null);

  return (
    <section
      aria-label={label}
      hidden={!isDetailOpen}
      className={`${styles.detailPane} ${isDetailOpen ? styles.detailPaneVisible : ''}`}
    >
      <ScrollArea
        className={styles.detailScrollArea}
        viewportClassName={styles.detailScrollViewport}
        viewportRef={viewportRef}
      >
        <TwoPaneDetailScrollerContext value={viewportRef}>
          {children}
        </TwoPaneDetailScrollerContext>
      </ScrollArea>
    </section>
  );
};
