'use client';

import { useEffect } from 'react';
import { trackInteractionModality } from '@zag-js/focus-visible';

/**
 * 直前の操作がマウス・タップかキーボードかを `<html data-modality>` に記録する。
 * preset の focusVisible 条件がこの値を見て、マウス・タップの後にスクリプトで戻ったフォーカスにはリングを出さない。
 * 判定は Ark UI（zag-js）が内部で使っているものと同じ処理に任せる。
 */
export const InteractionModalityTracker = () => {
  useEffect(() => {
    const root = document.documentElement;
    const stop = trackInteractionModality({
      onChange: ({ modality }) => {
        if (modality === null) {
          delete root.dataset.modality;
          return;
        }
        root.dataset.modality = modality;
      },
    });
    return () => {
      stop();
      delete root.dataset.modality;
    };
  }, []);

  return null;
};
