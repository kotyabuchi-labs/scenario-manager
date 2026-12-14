import { vi } from 'vitest';

/** レイアウトのない jsdom で Ark のフォーカストラップが要素を可視と判定するようにする。 */
export const mockVisibleClientRects = () => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([
    new DOMRect(0, 0, 1, 1),
  ] as unknown as DOMRectList);
};
