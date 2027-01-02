'use client';

import { useCallback } from 'react';
import { useSetAtom } from 'jotai';
import { isNil } from 'ramda';

import { useSystemMessageActions } from './useSystemMessage';

import { AUTH_FAILED_MESSAGE, LOGIN_OPERATION } from '@/lib/authResult';
import { getAppLogger } from '@/lib/logger';
import {
  AUTH_WINDOW_NAME,
  getAuthWindowFeatures,
  startAuthFlow,
} from '@/lib/startAuthFlow';
import { createClient } from '@/lib/supabase/client';
import { setLoginPopupAtom } from '@/store/loginPopup';

import type { LoginProvider } from '@/lib/loginProvider';
import type { LoginPopup } from '@/store/loginPopup';

const logger = getAppLogger(['app', 'auth']);

/** 認証の画面を開く。始められなければ false、別ウィンドウで開いたらそのウィンドウを返す。 */
const startAuth = async (
  provider: LoginProvider,
  returnTo: string | undefined,
): Promise<boolean | LoginPopup> => {
  const supabase = createClient();
  const redirectTo = `${window.location.origin}/auth/callback`;

  if (!startAuthFlow({ provider, linkFrom: null }, returnTo)) {
    // SP: リダイレクト方式（ポップアップはブロックされるため）
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo },
    });
    return isNil(error);
  }

  // PC: ポップアップ方式
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (!isNil(error) || !data.url) return false;

  const popup = window.open(
    data.url,
    AUTH_WINDOW_NAME,
    getAuthWindowFeatures(),
  );
  // ブラウザーが別ウィンドウを止めると null になる
  return isNil(popup) ? false : { window: popup, provider, isLinking: false };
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
