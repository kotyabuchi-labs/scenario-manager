import { useEffect, useState } from 'react';
import { isNil } from 'ramda';

import type { CSSProperties, RefObject } from 'react';

type VisualViewportBox = { top: number; height: number };

/**
 * 画面に見えている範囲（キーボードを除いた範囲）の位置と高さを、ダイアログの外枠に渡す CSS 変数で返す。
 *
 * iPhone の Safari はキーボードを開いても fixed の基準（レイアウトの範囲）を縮めないので、
 * そのままではダイアログの下側がキーボードに隠れ、フォーカスした欄まで中身がスクロールしない。
 * 見えている範囲が変わるたびに外枠をそこへ合わせ、フォーカス中の欄をダイアログの中で見える位置まで動かす。
 */
export const useVisualViewportBox = (
  enabled: boolean,
  contentRef: RefObject<HTMLElement | null>,
): CSSProperties | undefined => {
  const [box, setBox] = useState<VisualViewportBox | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || isNil(viewport)) return;

    let frame = 0;
    const update = () => {
      const { offsetTop: top, height } = viewport;
      // 位置も高さも変わらないスクロールでは描画し直さない
      setBox((prev) =>
        prev?.top === top && prev.height === height ? prev : { top, height },
      );
      // 外枠の大きさが変わってから、フォーカス中の欄を見える位置へ動かす
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const active = document.activeElement;
        if (
          active instanceof HTMLElement &&
          contentRef.current?.contains(active)
        ) {
          active.scrollIntoView({ block: 'nearest' });
        }
      });
    };

    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, [enabled, contentRef]);

  if (!enabled || isNil(box)) return undefined;
  return {
    '--visual-viewport-top': `${box.top}px`,
    '--visual-viewport-height': `${box.height}px`,
  } as CSSProperties;
};
