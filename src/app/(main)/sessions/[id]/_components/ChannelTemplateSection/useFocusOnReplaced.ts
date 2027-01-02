import { useEffect, useRef } from 'react';
import { isNil } from 'ramda';

/**
 * 中身が入れ替わって、フォーカスのあった要素が無くなったら、選んであるものか、新しい中身の最初の操作へ移す。
 * 操作が無ければ、渡した ref の要素そのものに移す
 */
export const useFocusOnReplaced = (view: string) => {
  const ref = useRef<HTMLDivElement>(null);
  const shownView = useRef(view);
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    const container = ref.current;
    if (isNil(container) || document.activeElement !== document.body) return;
    const control =
      container.querySelector<HTMLElement>('input:checked:enabled') ??
      container.querySelector<HTMLElement>(
        'a[href], button:enabled, input:enabled',
      );
    (control ?? container).focus();
  }, [view]);
  return ref;
};
