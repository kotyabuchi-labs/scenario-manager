'use client';

import { useCallback } from 'react';

import { useSystemMessageActions } from './useSystemMessage';

import { AUTH_RETURN_TO_KEY, normalizeAuthReturnTo } from '@/lib/authReturnTo';
import { createClient } from '@/lib/supabase/client';

const POPUP_WIDTH = 500;
const POPUP_HEIGHT = 700;

/**
 * Discord ログインを始める。
 * ポップアップからの結果は AuthPopupListener がアプリ全体で1か所だけ受け取る。
 */
export const useDiscordAuth = () => {
  const { addMessage } = useSystemMessageActions();

  const login = useCallback(
    async (returnTo?: string) => {
      const isMobile = window.innerWidth < 768;
      const supabase = createClient();
      window.sessionStorage.setItem(
        AUTH_RETURN_TO_KEY,
        normalizeAuthReturnTo(returnTo),
      );

      if (isMobile) {
        // SP: リダイレクト方式（ポップアップはブロックされるため）
        await supabase.auth.signInWithOAuth({
          provider: 'discord',
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        return;
      }

      // PC: ポップアップ方式
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'discord',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          skipBrowserRedirect: true,
        },
      });

      if (error || !data.url) {
        addMessage(
          'danger',
          '認証の開始に失敗しました。もう一度お試しください。',
        );
        return;
      }

      const left = Math.round(
        window.screenX + (window.outerWidth - POPUP_WIDTH) / 2,
      );
      const top = Math.round(
        window.screenY + (window.outerHeight - POPUP_HEIGHT) / 2,
      );

      window.open(
        data.url,
        'discord-auth',
        `width=${POPUP_WIDTH},height=${POPUP_HEIGHT},left=${left},top=${top}`,
      );
    },
    [addMessage],
  );

  return { login };
};
