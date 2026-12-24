import { isNil } from 'ramda';
import { vi } from 'vitest';

/** 2ペインに切り替わる本体の幅 */
export const WIDE = 1072;

/** 2ペインの外枠の幅を決める。ほかの要素は jsdom の既定（大きさ0）のままにする。 */
export const mockShellWidth = (width: number) => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const isShell = !isNil(this.querySelector(':scope > [data-pane-open]'));
      return new DOMRect(0, 0, isShell ? width : 0, 0);
    },
  );
};
