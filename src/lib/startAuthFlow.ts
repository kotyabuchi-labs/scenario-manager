import { ulid } from 'ulid';

import { saveAuthFlow } from './authFlow';
import {
  AUTH_FLOW_ID_KEY,
  AUTH_RETURN_TO_KEY,
  AUTH_STARTED_AT_KEY,
  normalizeAuthReturnTo,
} from './authReturnTo';

import type { AuthFlow } from './authFlow';

const POPUP_WIDTH = 500;
const POPUP_HEIGHT = 700;
const LANDING_PATH = '/';

/** 同じ名前で開くと、前に開いた認証のウィンドウを使い回す */
export const AUTH_WINDOW_NAME = 'login-auth';

/**
 * 戻り先と、始めた認証の目印を残す。別ウィンドウで開くかを返す。
 * 戻り先を渡さなければいまの画面に戻る（ランディングからはホームへ移る）。
 */
export const startAuthFlow = (
  start: Pick<AuthFlow, 'provider' | 'linkFrom'>,
  returnTo?: string,
) => {
  // スマホは別ウィンドウが止められるので、同じタブで移る
  const isPopup = window.innerWidth >= 768;
  const { pathname, search, hash } = window.location;
  const startedAt = normalizeAuthReturnTo(`${pathname}${search}${hash}`);
  window.sessionStorage.setItem(AUTH_STARTED_AT_KEY, startedAt);
  window.sessionStorage.setItem(
    AUTH_RETURN_TO_KEY,
    normalizeAuthReturnTo(
      returnTo ?? (pathname === LANDING_PATH ? null : startedAt),
    ),
  );

  const id = ulid();
  window.sessionStorage.setItem(AUTH_FLOW_ID_KEY, id);
  saveAuthFlow({ ...start, id, isPopup });
  return isPopup;
};

/** 認証の別ウィンドウを、いまのウィンドウの中央に開くための指定。 */
export const getAuthWindowFeatures = () => {
  const left = Math.round(
    window.screenX + (window.outerWidth - POPUP_WIDTH) / 2,
  );
  const top = Math.round(
    window.screenY + (window.outerHeight - POPUP_HEIGHT) / 2,
  );
  return `width=${POPUP_WIDTH},height=${POPUP_HEIGHT},left=${left},top=${top}`;
};
