'use client';

import { useEffect, useRef } from 'react';

import { observeOverlayScrollbar } from './observeOverlayScrollbar';
import { observeScrollEdges } from './observeScrollEdges';
import * as styles from './styles';

import type { ReactNode, Ref } from 'react';

export type ScrollAreaProps = {
  children: ReactNode;
  /**
   * 外枠（スクロールしない）に当てるクラス。高さの上限（maxHeight / height）や面の背景はここに付ける
   */
  className?: string;
  /**
   * スクロールする領域に当てるクラス。余白をスクロールの内側に取りたいときはここに付ける
   */
  viewportClassName?: string;
  /** スクロール操作を保ったままバーを非表示にする。 */
  scrollbar?: 'auto' | 'hidden';
  /** スクロールする要素。スクロール位置の保存・復元に使う */
  viewportRef?: Ref<HTMLDivElement>;
};

/**
 * ScrollArea - 縦にスクロールする領域（横にははみ出させない）
 *
 * 続きがある側の端（上・下）を、スクロール位置に応じてぼかして消す。
 * スクロールできないときや端まで来たときは、その側をぼかさない。
 * スクロールバーはブラウザ標準のもの（globals.css で色を揃えている）をそのまま使う。
 *
 * 高さは外枠（className）で決める。外枠に maxHeight / height を付けると、
 * 中身がそれを超えたときだけスクロールする。
 * 画面幅によってはスクロールさせない（ページ全体でスクロールさせる）ときは、
 * 外枠で CSS 変数 `--scroll-area-overflow-y` を `visible` にする（既定は `auto`）。
 *
 * スクロールバーと同じ幅の空きを左右両方に取る（scrollbar-gutter: stable both-edges）ので、
 * 中身の左右の余白はスクロールバーの有無で偏らない。スクロールバーを中身に重ねて表示する環境
 * （スマホ・タブレット・macOS の既定）では空きが 0 になるので、同じ幅の余白を中身の側で補う。
 * 角丸の面の中に置くときは、外枠に余白（上下 12px 程度）を取ってスクロール領域を角から離す。
 * そうしないとスクロールバーの矢印が角丸で欠ける。左右の余白は、つまみ自体に透明な余白
 * （sizes.scrollbarThumbInset）があるので、その分を差し引いて見た目の距離を決める。
 */
export const ScrollArea = ({
  children,
  className,
  viewportClassName,
  scrollbar = 'auto',
  viewportRef,
}: ScrollAreaProps) => {
  const viewportElementRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = viewportElementRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;
    const stopEdges = observeScrollEdges(viewport, content);
    // バーを隠すときは空きを取らない設計なので、余白を補わない
    const stopOverlay =
      scrollbar === 'hidden' ? undefined : observeOverlayScrollbar(viewport);
    return () => {
      stopEdges();
      stopOverlay?.();
    };
  }, [scrollbar]);

  // 内部の監視用と、呼び出し側（スクロール位置の保存・復元）の両方に要素を渡す
  const setViewport = (element: HTMLDivElement | null) => {
    viewportElementRef.current = element;
    if (typeof viewportRef === 'function') {
      viewportRef(element);
    } else if (viewportRef) {
      viewportRef.current = element;
    }
  };

  return (
    <div className={`${styles.root} ${className ?? ''}`}>
      <div
        ref={setViewport}
        className={`${styles.viewport} ${scrollbar === 'hidden' ? styles.viewportWithoutScrollbar : ''} ${viewportClassName ?? ''}`}
      >
        <div ref={contentRef} className={styles.content}>
          {children}
        </div>
      </div>
    </div>
  );
};
