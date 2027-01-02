import { atom } from 'jotai';

import type { LoginProvider } from '@/lib/loginProvider';

/**
 * 認証の途中の別ウィンドウ。
 * 別オリジンの Window は中身を読むと例外になるので、そのまま atom に入れず包んで持つ。
 */
type LoginPopup = {
  window: Pick<Window, 'closed' | 'close'>;
  provider: LoginProvider;
  /** ログイン中の利用者への連携か */
  isLinking: boolean;
};

/** ログインを始める部品と、結果を受け取る部品が分かれているので共有する。認証の途中でなければ null */
export const loginPopupAtom = atom<LoginPopup | null>(null);

/** 認証の別ウィンドウを開いた・終えたときに書き込む。台帳の抽出器が操作を追えるよう、書き込み専用にする */
export const setLoginPopupAtom = atom(
  null,
  (_get, set, popup: LoginPopup | null) => set(loginPopupAtom, popup),
);

export type { LoginPopup };
