import { isNil } from 'ramda';

/** 選択中の項目を表す属性。切り替えの部品はどれか1つを必ず持つ。 */
const SELECTED_SELECTOR = [
  '[aria-current="page"]',
  '[aria-current="location"]',
  '[aria-selected="true"]',
  '[aria-pressed="true"]',
  '[data-state="on"]',
  '[data-part="item"][data-state="checked"]',
].join(',');

const SELECTION_ATTRIBUTES = [
  'aria-current',
  'aria-selected',
  'aria-pressed',
  'data-state',
];

/**
 * host の中の選択中の項目に indicator を重ね、選択と大きさの変化を追う。
 * 返り値は監視をやめる関数。
 */
export const followSelection = (host: HTMLElement, indicator: HTMLElement) => {
  if (typeof ResizeObserver === 'undefined') return;

  let previous = '';
  const resizeObserver = new ResizeObserver(() => place(false));

  // animate は選択が移ったときだけ。大きさの変化には遅れずに付いていく。
  const place = (animate: boolean) => {
    const selected = host.querySelector<HTMLElement>(SELECTED_SELECTOR);
    if (isNil(selected) || selected.offsetWidth === 0) {
      previous = '';
      indicator.dataset.visible = 'false';
      delete host.dataset.indicator;
      return;
    }

    const box = [
      selected.offsetLeft,
      selected.offsetTop,
      selected.offsetWidth,
      selected.offsetHeight,
    ];
    if (box.join() === previous) return;

    // 隠れていた状態から出すときは、前の位置から滑らせない
    indicator.dataset.animate = String(animate && previous !== '');
    previous = box.join();
    const [left, top, width, height] = box;
    indicator.style.setProperty('--indicator-left', `${left}px`);
    indicator.style.setProperty('--indicator-top', `${top}px`);
    indicator.style.setProperty('--indicator-width', `${width}px`);
    indicator.style.setProperty('--indicator-height', `${height}px`);
    indicator.style.setProperty(
      '--indicator-radius',
      getComputedStyle(selected).borderRadius,
    );
    indicator.dataset.visible = 'true';
    host.dataset.indicator = 'ready';
    resizeObserver.observe(selected);
  };

  place(false);
  resizeObserver.observe(host);
  const mutationObserver = new MutationObserver(() => place(true));
  mutationObserver.observe(host, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: SELECTION_ATTRIBUTES,
  });

  return () => {
    mutationObserver.disconnect();
    resizeObserver.disconnect();
    delete host.dataset.indicator;
  };
};
