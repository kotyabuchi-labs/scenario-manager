import { clamp, isNil } from 'ramda';

/** 左上の位置と大きさ（px） */
export type Box = { x: number; y: number; width: number; height: number };
type Size = Pick<Box, 'width' | 'height'>;

/** 要素の周りに写す幅。どの画面のどこかが分かる広さにする */
const SURROUNDING = { width: 120, height: 80 };
/** 小さい要素でも、これより狭い範囲にはしない */
const MIN_RANGE = { width: 720, height: 320 };

/** 1方向の範囲。要素を真ん中に置き、画面からはみ出す分は内側に寄せる */
const spanAround = (
  start: number,
  length: number,
  surrounding: number,
  min: number,
  limit: number,
) => {
  const span = Math.min(limit, Math.max(min, length + surrounding * 2));
  return {
    start: Math.round(clamp(0, limit - span, start + length / 2 - span / 2)),
    length: Math.round(span),
  };
};

/** 選んだ要素の周りの、画像に写す範囲。画面に見えている範囲を超えない。 */
export const findCaptureRange = (target: Box, screen: Size): Box => {
  const horizontal = spanAround(
    target.x,
    target.width,
    SURROUNDING.width,
    MIN_RANGE.width,
    screen.width,
  );
  const vertical = spanAround(
    target.y,
    target.height,
    SURROUNDING.height,
    MIN_RANGE.height,
    screen.height,
  );
  return {
    x: horizontal.start,
    y: vertical.start,
    width: horizontal.length,
    height: vertical.length,
  };
};

export const isOverlapping = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

const intersect = (a: Box, b: Box): Box => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  };
};

const CLIPPING_OVERFLOWS = ['auto', 'scroll', 'hidden', 'clip'];

const isClipping = (element: Element) => {
  const { overflowX, overflowY } = getComputedStyle(element);
  return [overflowX, overflowY].some((value) =>
    CLIPPING_OVERFLOWS.includes(value),
  );
};

/**
 * 外側の要素に隠れている分を除く。position は、いま見ている部品の置き方。
 * 固定された部品（fixed）は外側に隠れず、浮いた部品（absolute）は基準になる外側の要素からだけ隠れる。
 */
const clipByAncestors = (
  box: Box,
  element: Element,
  position = getComputedStyle(element).position,
): Box => {
  const { parentElement } = element;
  // 画面全体のスクロールは、画面の大きさで切る
  if (
    position === 'fixed' ||
    isNil(parentElement) ||
    parentElement === document.body
  )
    return box;
  const outer = getComputedStyle(parentElement).position;
  if (position === 'absolute' && ['', 'static'].includes(outer))
    return clipByAncestors(box, parentElement, position);
  return clipByAncestors(
    isClipping(parentElement)
      ? intersect(box, parentElement.getBoundingClientRect())
      : box,
    parentElement,
    outer,
  );
};

/** 要素のうち、スクロールする領域や画面に隠れずに見えている部分 */
export const measureVisibleBox = (element: Element, screen: Size): Box =>
  intersect(clipByAncestors(element.getBoundingClientRect(), element), {
    x: 0,
    y: 0,
    ...screen,
  });
