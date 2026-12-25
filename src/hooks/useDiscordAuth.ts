'use client';

import { useCallback } from 'react';
import { isNil } from 'ramda';

import { useSystemMessageActions } from './useSystemMessage';

import { AUTH_FAILED_MESSAGE, LOGIN_OPERATION } from '@/lib/authResult';
import {
  AUTH_RETURN_TO_KEY,
  AUTH_STARTED_AT_KEY,
  normalizeAuthReturnTo,
} from '@/lib/authReturnTo';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/client';

const logger = getAppLogger(['app', 'auth']);

const POPUP_WIDTH = 500;
const POPUP_HEIGHT = 700;

const LANDING_PATH = '/';

/** 認証の画面を開く。始められなければ false を返す。 */
const startDiscordAuth = async (returnTo: string | undefined) => {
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

  if (isMobile) {
    // SP: リダイレクト方式（ポップアップはブロックされるため）
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    return isNil(error);
  }

  // PC: ポップアップ方式
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'discord',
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
    'discord-auth',
    `width=${POPUP_WIDTH},height=${POPUP_HEIGHT},left=${left},top=${top}`,
  );
  // ブラウザーが別ウィンドウを止めると null になる
  return !isNil(popup);
};

/**
 * Discord ログインを始める。戻り先を渡さなければいまの画面に戻る（ランディングからはホームへ移る）。
 * ポップアップからの結果は AuthPopupListener がアプリ全体で1か所だけ受け取る。
 */
export const useDiscordAuth = () => {
  const { addMessage, clearOperation } = useSystemMessageActions();

  const login = useCallback(
    async (returnTo?: string) => {
      // 前に失敗した知らせを、やり直しの結果と並べない
      clearOperation(LOGIN_OPERATION);
      try {
        const isStarted = await startDiscordAuth(returnTo);
        if (!isStarted)
          addMessage('danger', AUTH_FAILED_MESSAGE, LOGIN_OPERATION);
      } catch (error) {
        logger.error`Discord の認証を始められませんでした: ${error}`;
        addMessage('danger', AUTH_FAILED_MESSAGE, LOGIN_OPERATION);
      }
    },
    [addMessage, clearOperation],
  );

  return { login };
};
