/** 端に達したとみなす誤差（小数ピクセルの丸めで 1px ずれることがある） */
const SCROLL_EDGE_TOLERANCE = 1;

/**
 * スクロール要素の「上・下にまだ続きがあるか」を監視し、data 属性に反映する
 *
 * - data-can-scroll-up: 上に続きがある
 * - data-can-scroll-down: 下に続きがある
 *
 * スクロール・要素や中身の大きさの変化のたびに更新する（1フレームに1回まで）。
 * 戻り値で監視を止める。
 */
export const observeScrollEdges = (
  viewport: HTMLElement,
  content: HTMLElement,
) => {
  let frameId = 0;

  const update = () => {
    const maxScrollTop = viewport.scrollHeight - viewport.clientHeight;
    viewport.dataset.canScrollUp = String(
      viewport.scrollTop > SCROLL_EDGE_TOLERANCE,
    );
    viewport.dataset.canScrollDown = String(
      maxScrollTop - viewport.scrollTop > SCROLL_EDGE_TOLERANCE,
    );
  };

  const scheduleUpdate = () => {
    if (frameId) return;
    frameId = requestAnimationFrame(() => {
      frameId = 0;
      update();
    });
  };

  const resizeObserver = new ResizeObserver(scheduleUpdate);
  resizeObserver.observe(viewport);
  resizeObserver.observe(content);
  viewport.addEventListener('scroll', scheduleUpdate, { passive: true });
  update();

  return () => {
    viewport.removeEventListener('scroll', scheduleUpdate);
    resizeObserver.disconnect();
    if (frameId) cancelAnimationFrame(frameId);
  };
};
