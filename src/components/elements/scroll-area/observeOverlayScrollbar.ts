const SCROLLING_OVERFLOW = new Set(['auto', 'scroll']);

/**
 * スクロールバーが中身の上に重なって表示され、場所を取らないかを調べ、
 * viewport の data-overlay-scrollbar に書く。
 *
 * `scrollbar-gutter: stable both-edges` が取る空きは、スクロールバーが場所を取る環境
 * （Windows など）にしか現れない。スマホ・タブレット・macOS の既定のように重ねて表示する
 * 環境では空きが 0 になり、空きを左右の余白に数えている面では中身が端に寄る。
 * その環境を見分けて、CSS で同じ幅の余白を補えるようにする。
 *
 * スクロールしない設定（`--scroll-area-overflow-y: visible`）のときは空きが元々無いので、
 * 補う対象にしない。コンテナクエリで設定が切り替わるため、大きさが変わるたびに調べ直す。
 * 返り値は監視をやめる関数。
 */
export const observeOverlayScrollbar = (viewport: HTMLElement) => {
  const update = () => {
    const isScrollable = SCROLLING_OVERFLOW.has(
      getComputedStyle(viewport).overflowY,
    );
    const hasGutter = viewport.offsetWidth > viewport.clientWidth;
    viewport.dataset.overlayScrollbar = String(isScrollable && !hasGutter);
  };

  update();
  const observer = new ResizeObserver(update);
  observer.observe(viewport);
  return () => observer.disconnect();
};
