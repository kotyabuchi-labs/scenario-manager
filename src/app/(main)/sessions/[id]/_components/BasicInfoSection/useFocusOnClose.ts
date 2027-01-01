import { useEffect, useRef } from 'react';

/**
 * 編集を閉じると、押したボタンごと入力欄が消えてフォーカスが外れる。閉じたら、編集を開くボタンに移す。
 * 待つ間に別の場所へ移っていたら動かさない。返り値を編集のボタンの ref に渡す。
 */
export const useFocusOnClose = (isEditing: boolean) => {
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    const isFocusLost = document.activeElement === document.body;
    if (wasEditing.current && !isEditing && isFocusLost)
      editButtonRef.current?.focus();
    wasEditing.current = isEditing;
  }, [isEditing]);
  return editButtonRef;
};
