import { isNil } from 'ramda';

import { findPickTarget } from './describeElement';

/** 押せない部品と iframe はイベントを出さないので、選んでいる間だけ親に当てる（globals.css） */
const UNHITTABLE_SELECTOR = ':disabled, iframe';

/** ダイアログと、その背景。選ぶ間の、閉じる動きの途中のものと、選んだあとに開き直したもの */
export const DIALOG_SELECTOR =
  '[data-part="backdrop"], [data-part="positioner"]';

const containsPoint = (element: Element, x: number, y: number) => {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  return left <= x && x <= right && top <= y && y <= bottom;
};

/** 画面のその位置に見えている要素のうち、選ぶ対象になるもの */
export const findElementAt = (x: number, y: number): Element | null => {
  const hit = document.elementFromPoint(x, y);
  if (isNil(hit) || !isNil(hit.closest(DIALOG_SELECTOR))) return null;
  // 内側の部品ほど後ろに並ぶ
  const unhittable = Array.from(hit.querySelectorAll(UNHITTABLE_SELECTOR))
    .filter(
      (element) =>
        containsPoint(element, x, y) &&
        element.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
        }),
    )
    .at(-1);
  return findPickTarget(unhittable ?? hit);
};
