import { useEffect, useRef } from 'react';
import { isNil } from 'ramda';

/**
 * 保存中は入力欄が画面から消えるのでフォーカスが外れる。失敗して入力欄に戻ったら、押したボタンに戻す。
 * 待つ間に別の欄へ移っていたら、入力の邪魔をしないよう動かさない。
 * 返り値を保存のボタンの ref に渡す。
 */
export const useFocusOnSaveError = (
  isSaving: boolean,
  error: string | null,
) => {
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const isFocusLost = document.activeElement === document.body;
    if (!isSaving && !isNil(error) && isFocusLost)
      saveButtonRef.current?.focus();
  }, [isSaving, error]);
  return saveButtonRef;
};
