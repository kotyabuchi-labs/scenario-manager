import { useCallback, useEffect } from 'react';
import { useAtomValue, useSetAtom, useStore } from 'jotai';
import { isNil } from 'ramda';

import { clearAuthReturnTo } from '@/lib/authReturnTo';
import { loginPopupAtom, setLoginPopupAtom } from '@/store/loginPopup';

const CLOSED_CHECK_INTERVAL_MS = 400;

/** 認証の別ウィンドウが開いている間を見張り、閉じられたら認証をやめたものとして扱う。 */
export const useLoginPopup = () => {
  const popup = useAtomValue(loginPopupAtom);
  const setPopup = useSetAtom(setLoginPopupAtom);
  const store = useStore();

  /** 認証を待つのをやめる。別ウィンドウは下の後始末で閉じる */
  const stopWaiting = useCallback(() => {
    clearAuthReturnTo();
    setPopup(null);
  }, [setPopup]);

  /**
   * 認証の結果を受けて待つのをやめる。取り消しと失敗はほかのタブの認証からも届くので、
   * 待っている間はここでやめず、自分の別ウィンドウが閉じるのを見張りに任せる。
   */
  const settle = useCallback(
    (isLoggedIn: boolean) => {
      if (isLoggedIn || isNil(store.get(loginPopupAtom))) stopWaiting();
    },
    [store, stopWaiting],
  );

  useEffect(() => {
    if (isNil(popup)) return;
    let wasClosed = false;
    const timer = window.setInterval(() => {
      // 認証を終えたときもウィンドウは閉じる。結果が届くのを1回分待つ
      if (popup.window.closed && wasClosed) stopWaiting();
      wasClosed = popup.window.closed;
    }, CLOSED_CHECK_INTERVAL_MS);
    // やめたときも、認証を始めた画面を離れたときも、別ウィンドウを残さない
    return () => {
      window.clearInterval(timer);
      popup.window.close();
    };
  }, [popup, stopWaiting]);

  return { isWaiting: !isNil(popup), stopWaiting, settle };
};
