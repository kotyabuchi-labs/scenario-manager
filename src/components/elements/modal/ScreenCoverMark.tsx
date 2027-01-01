'use client';

import { useEffect } from 'react';
import { useSetAtom } from 'jotai';

import { addScreenCoverAtom } from '@/store/screenCover';

/**
 * ダイアログの中に置くと、閉じる動きが終わって中身が消えるまで、画面を覆っていることを後ろの画面に伝える。
 * 覆われている間は、後ろの画面の知らせは読み上げられず、フォーカスもダイアログに引き戻されるため。
 */
export const ScreenCoverMark = () => {
  const addScreenCover = useSetAtom(addScreenCoverAtom);

  useEffect(() => {
    addScreenCover(1);
    return () => addScreenCover(-1);
  }, [addScreenCover]);

  return null;
};
