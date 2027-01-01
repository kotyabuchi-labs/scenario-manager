'use client';

import { useCallback } from 'react';
import { useSetAtom } from 'jotai';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { useSystemMessageActions } from './useSystemMessage';

import { saveAuthFlow } from '@/lib/authFlow';
import { AUTH_FAILED_MESSAGE, LOGIN_OPERATION } from '@/lib/authResult';
import {
  AUTH_FLOW_ID_KEY,
  AUTH_RETURN_TO_KEY,
  AUTH_STARTED_AT_KEY,
  normalizeAuthReturnTo,
} from '@/lib/authReturnTo';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/client';
import { setLoginPopupAtom } from '@/store/loginPopup';

import type { LoginProvider } from '@/lib/loginProvider';
import type { LoginPopup } from '@/store/loginPopup';

const logger = getAppLogger(['app', 'auth']);

const POPUP_WIDTH = 500;
const POPUP_HEIGHT = 700;

const LANDING_PATH = '/';
/** 同じ名前で開くと、前に開いた認証のウィンドウを使い回す */
const AUTH_WINDOW_NAME = 'login-auth';

/** 認証の画面を開く。始められなければ false、別ウィンドウで開いたらそのウィンドウを返す。 */
const startAuth = async (
  provider: LoginProvider,
  returnTo: string | undefined,
): Promise<boolean | LoginPopup> => {
  const isMobile = window.innerWidth < 768;
  const supabase = createClient();
  const { pathname, search, hash } = window.location;
  const startedAt = normalizeAuthReturnTo(`${pathname}${search}${hash}`);
  window.sessionStorage.setItem(AUTH_STARTED_AT_KEY, startedAt);
  window.sessionStorage.setItem(
    AUTH_RETURN_TO_KEY,
    normalizeAuthReturnTo(
      returnTo ?? (pathname === LANDING_PATH ? null : startedAt),
    ),
  );

  const flowId = ulid();
  window.sessionStorage.setItem(AUTH_FLOW_ID_KEY, flowId);
  saveAuthFlow({ id: flowId, provider, isPopup: !isMobile });

  if (isMobile) {
    // SP: リダイレクト方式（ポップアップはブロックされるため）
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    return isNil(error);
  }

  // PC: ポップアップ方式
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      skipBrowserRedirect: true,
    },
  });
  if (!isNil(error) || !data.url) return false;

  const left = Math.round(
    window.screenX + (window.outerWidth - POPUP_WIDTH) / 2,
  );
  const top = Math.round(
    window.screenY + (window.outerHeight - POPUP_HEIGHT) / 2,
  );
  const popup = window.open(
    data.url,
    AUTH_WINDOW_NAME,
    `width=${POPUP_WIDTH},height=${POPUP_HEIGHT},left=${left},top=${top}`,
  );
  // ブラウザーが別ウィンドウを止めると null になる
  return isNil(popup) ? false : { window: popup, provider };
};

/**
 * 選んだ方法でログインを始める。戻り先を渡さなければいまの画面に戻る（ランディングからはホームへ移る）。
 * ポップアップからの結果は AuthPopupListener がアプリ全体で1か所だけ受け取る。
 */
export const useLogin = () => {
  const { addMessage, clearOperation } = useSystemMessageActions();
  const setLoginPopup = useSetAtom(setLoginPopupAtom);

  const login = useCallback(
    async (provider: LoginProvider, returnTo?: string) => {
      // 前に失敗した知らせを、やり直しの結果と並べない
      clearOperation(LOGIN_OPERATION);
      try {
        const started = await startAuth(provider, returnTo);
        if (started === false)
          addMessage('danger', AUTH_FAILED_MESSAGE, LOGIN_OPERATION);
        else if (started !== true) setLoginPopup(started);
      } catch (error) {
        logger.error`${provider} の認証を始められませんでした: ${error}`;
        addMessage('danger', AUTH_FAILED_MESSAGE, LOGIN_OPERATION);
      }
    },
    [addMessage, clearOperation, setLoginPopup],
  );

  return { login };
};
