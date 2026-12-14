'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { AUTH_RETURN_TO_KEY, normalizeAuthReturnTo } from '@/lib/authReturnTo';

import type { Route } from 'next';

type AuthMessage =
  | {
      type: 'success';
      redirectTo: Route<string>;
      isNewUser: boolean;
      nickname?: string;
    }
  | { type: 'error'; message: string };

const AUTH_CHANNEL = 'auth';

/**
 * ログインのポップアップから届く結果を受け取る。
 * BroadcastChannel は同じ名前の全チャンネルに届くので、アプリの外枠に1つだけ置く。
 */
export const AuthPopupListener = () => {
  const router = useRouter();
  const { addMessage } = useSystemMessageActions();

  useEffect(() => {
    const channel = new BroadcastChannel(AUTH_CHANNEL);

    channel.onmessage = (event: MessageEvent<AuthMessage>) => {
      const data = event.data;
      if (data.type === 'error') {
        addMessage('danger', data.message);
        return;
      }

      const returnTo = normalizeAuthReturnTo(
        window.sessionStorage.getItem(AUTH_RETURN_TO_KEY) ?? data.redirectTo,
      );
      if (!data.isNewUser) {
        addMessage(
          'success',
          data.nickname
            ? `おかえりなさい、${data.nickname}さん`
            : 'ログインしました',
        );
      }
      // 移動は待機中の refresh を捨てるので、移動を先に積んでから取り直す。
      // 取り直しで共通レイアウトのログイン状態（ヘッダーの表示・新規登録の案内）が更新される。
      router.push(returnTo as Route);
      router.refresh();
    };

    return () => {
      channel.close();
    };
  }, [router, addMessage]);

  return null;
};
