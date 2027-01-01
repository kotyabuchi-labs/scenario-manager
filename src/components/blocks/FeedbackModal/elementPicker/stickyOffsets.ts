import { isNil } from 'ramda';

export type Offset = { x: number; y: number };

const isSticky = (element: Element): element is HTMLElement =>
  element instanceof HTMLElement &&
  getComputedStyle(element).position === 'sticky';

/**
 * 張り付く部品（position: sticky）が、本来の位置からどれだけずれて見えているか。
 * 画像の中ではスクロールが起きず張り付かないので、この分だけ動かして描く。
 * 測る間だけ張り付きを外す。すぐに戻すので、画面には出ない。
 */
export const readStickyOffsets = (
  candidates: Iterable<Element>,
): Map<Element, Offset> => {
  // 外側の部品から順に見る
  const elements = Array.from(candidates)
    .filter(isSticky)
    .sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
  const stuck = elements.map((element) => element.getBoundingClientRect());
  const original = elements.map(({ style }) => ({
    value: style.getPropertyValue('position'),
    priority: style.getPropertyPriority('position'),
  }));
  for (const { style } of elements)
    style.setProperty('position', 'static', 'important');
  const natural = elements.map((element) => element.getBoundingClientRect());
  elements.forEach(({ style }, index) => {
    const before = original[index];
    if (isNil(before) || before.value === '') style.removeProperty('position');
    else style.setProperty('position', before.value, before.priority);
  });

  const offsets = new Map<Element, Offset>();
  const total = new Map<Element, Offset>();
  elements.forEach((element, index) => {
    const from = natural[index];
    const to = stuck[index];
    if (isNil(from) || isNil(to)) return;
    const moved = { x: to.x - from.x, y: to.y - from.y };
    total.set(element, moved);
    // 張り付く部品の中にある分は、外側の部品と一緒に動く
    const outer = elements
      .slice(0, index)
      .findLast((candidate) => candidate.contains(element));
    const shared = isNil(outer) ? undefined : total.get(outer);
    offsets.set(element, {
      x: moved.x - (shared?.x ?? 0),
      y: moved.y - (shared?.y ?? 0),
    });
  });
  return offsets;
};
