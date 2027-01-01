import { useCallback, useEffect } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { isNil } from 'ramda';

import { clearAuthReturnTo } from '@/lib/authReturnTo';
import { loginPopupAtom, setLoginPopupAtom } from '@/store/loginPopup';

const CLOSED_CHECK_INTERVAL_MS = 400;

/** 認証の別ウィンドウが開いている間を見張り、閉じられたら待つのをやめる。 */
export const useLoginPopup = () => {
  const popup = useAtomValue(loginPopupAtom);
  const setPopup = useSetAtom(setLoginPopupAtom);

  const stopWaiting = useCallback(() => setPopup(null), [setPopup]);

  /** 自分でやめる。あとから結果が届いても、ログインの状態だけを合わせて画面は移さない */
  const cancel = useCallback(() => {
    clearAuthReturnTo();
    stopWaiting();
  }, [stopWaiting]);

  useEffect(() => {
    if (isNil(popup)) return;
    let wasClosed = false;
    const timer = window.setInterval(() => {
      // 認証を終えたときもウィンドウは閉じる。結果が届くのを1回分待つ。
      // 認証先のページがつながりを切ると、開いていても閉じたように見える。遅れて届く結果を受け取れるよう、戻り先は忘れない
      if (popup.window.closed && wasClosed) stopWaiting();
      wasClosed = popup.window.closed;
    }, CLOSED_CHECK_INTERVAL_MS);
    // やめたときも、認証を始めた画面を離れたときも、別ウィンドウを残さない
    return () => {
      window.clearInterval(timer);
      popup.window.close();
    };
  }, [popup, stopWaiting]);

  return {
    waitingAuth: isNil(popup)
      ? null
      : { provider: popup.provider, isLinking: popup.isLinking },
    stopWaiting,
    cancel,
  };
};
