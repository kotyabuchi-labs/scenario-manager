'use client';

import { useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { LoginProgressDialog } from './LoginProgressDialog';
import { useLoginPopup } from './useLoginPopup';

import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import {
  AUTH_CHANNEL,
  AUTH_FAILED_KEY,
  AUTH_FAILED_MESSAGE,
  type AuthResult,
  LOGIN_OPERATION,
} from '@/lib/authResult';
import {
  AUTH_RETURN_TO_KEY,
  AUTH_STARTED_AT_KEY,
  normalizeAuthReturnTo,
} from '@/lib/authReturnTo';

import type { Route } from 'next';

/**
 * ログインの結果を受け取り、終わるまで後ろの画面を操作させない。ポップアップからは BroadcastChannel で、同じタブの失敗は sessionStorage の印で届く。
 * BroadcastChannel は同じ名前の全チャンネルに届くので、アプリの外枠に1つだけ置く。
 */
export const AuthPopupListener = () => {
  const router = useRouter();
  const { addMessage } = useSystemMessageActions();
  const { isWaiting, stopWaiting, settle } = useLoginPopup();
  // 戻り先の画面（読み込み中の骨組みを含む）に切り替わるまで true
  const [isMoving, startMoving] = useTransition();

  useEffect(() => {
    if (isNil(window.sessionStorage.getItem(AUTH_FAILED_KEY))) return;
    window.sessionStorage.removeItem(AUTH_FAILED_KEY);
    addMessage('danger', AUTH_FAILED_MESSAGE, LOGIN_OPERATION);
  }, [addMessage]);

  useEffect(() => {
    const channel = new BroadcastChannel(AUTH_CHANNEL);

    channel.onmessage = (event: MessageEvent<AuthResult>) => {
      const data = event.data;
      const isStartedHere = !isNil(
        window.sessionStorage.getItem(AUTH_STARTED_AT_KEY),
      );
      const savedReturnTo = window.sessionStorage.getItem(AUTH_RETURN_TO_KEY);
      settle(data.type === 'success');

      if (!isStartedHere) {
        // ほかのタブで始めたログイン。いまの画面のまま、ログインの状態だけを合わせる
        if (data.type === 'success') router.refresh();
        return;
      }
      if (data.type === 'canceled') return;
      if (data.type === 'error') {
        addMessage('danger', AUTH_FAILED_MESSAGE, LOGIN_OPERATION);
        return;
      }

      const returnTo = normalizeAuthReturnTo(savedReturnTo ?? data.redirectTo);
      if (!data.isNewUser) {
        addMessage(
          'success',
          data.nickname
            ? `おかえりなさい、${data.nickname}さん`
            : 'ログインしました',
          LOGIN_OPERATION,
        );
      }
      // 移動は待機中の refresh を捨てるので、移動を先に積んでから取り直す。
      // 取り直しで共通レイアウトのログイン状態（ヘッダーの表示・新規登録の案内）が更新される。
      startMoving(() => {
        router.push(returnTo as Route);
        router.refresh();
      });
    };

    return () => {
      channel.close();
    };
  }, [router, addMessage, settle]);

  return (
    <LoginProgressDialog
      isWaiting={isWaiting}
      isMoving={isMoving}
      onCancel={() => stopWaiting()}
    />
  );
};
