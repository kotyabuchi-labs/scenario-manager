'use client';

import { useEffect, useState, useTransition } from 'react';
import { useSetAtom } from 'jotai';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import {
  LoginProgressDialog,
  type LoginProgressDialogProps,
} from './LoginProgressDialog';
import { useLoginPopup } from './useLoginPopup';

import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import {
  AUTH_CHANNEL,
  AUTH_FAILED_KEY,
  AUTH_FAILED_MESSAGE,
  AUTH_LINK_RESULT_KEY,
  type AuthResult,
  LOGIN_OPERATION,
  parseStoredLinkResult,
} from '@/lib/authResult';
import {
  AUTH_FLOW_ID_KEY,
  AUTH_RETURN_TO_KEY,
  clearAuthReturnTo,
  normalizeAuthReturnTo,
} from '@/lib/authReturnTo';
import { type LinkResult, setLinkResultAtom } from '@/store/linkResult';

import type { Route } from 'next';

/** 連携の結果を、アプリ設定に渡す形にする。取りやめたときと、連携でないときは null */
const toLinkResult = ({
  type,
  flow,
}: Pick<AuthResult, 'type' | 'flow'>): LinkResult | null => {
  if (isNil(flow) || isNil(flow.linkFrom) || type === 'canceled') return null;
  return {
    provider: flow.provider,
    section: flow.linkFrom,
    status: type === 'linked' || type === 'conflict' ? type : 'failed',
  };
};

/**
 * ログインと連携の結果を受け取り、終わるまで後ろの画面を操作させない。ポップアップからは BroadcastChannel で、同じタブの失敗は sessionStorage の印で届く。
 * BroadcastChannel は同じ名前の全チャンネルに届くので、アプリの外枠に1つだけ置く。
 */
export const AuthPopupListener = () => {
  const router = useRouter();
  const { addMessage } = useSystemMessageActions();
  const setLinkResult = useSetAtom(setLinkResultAtom);
  const { waitingAuth, stopWaiting, cancel } = useLoginPopup();
  const [movingAuth, setMovingAuth] =
    useState<LoginProgressDialogProps['auth']>(null);
  // 戻り先の画面（読み込み中の骨組みを含む）に切り替わるまで true
  const [isMoving, startMoving] = useTransition();

  useEffect(() => {
    if (isNil(window.sessionStorage.getItem(AUTH_FAILED_KEY))) return;
    window.sessionStorage.removeItem(AUTH_FAILED_KEY);
    addMessage('danger', AUTH_FAILED_MESSAGE, LOGIN_OPERATION);
  }, [addMessage]);

  useEffect(() => {
    const stored = window.sessionStorage.getItem(AUTH_LINK_RESULT_KEY);
    if (isNil(stored)) return;
    window.sessionStorage.removeItem(AUTH_LINK_RESULT_KEY);
    setLinkResult(toLinkResult(parseStoredLinkResult(stored)));
  }, [setLinkResult]);

  useEffect(() => {
    const channel = new BroadcastChannel(AUTH_CHANNEL);

    channel.onmessage = (event: MessageEvent<AuthResult>) => {
      const data = event.data;
      const { flow } = data;

      if (
        isNil(flow) ||
        flow.id !== window.sessionStorage.getItem(AUTH_FLOW_ID_KEY)
      ) {
        // ほかのタブで始めたログイン。いまの画面のまま、ログインの状態だけを合わせる
        if (data.type === 'success') {
          cancel();
          router.refresh();
        }
        if (data.type === 'linked') router.refresh();
        return;
      }
      // 同時に2つ認証を始めると、前の認証の結果が今の番号で届くことがある。開いている別ウィンドウは閉じず、待つのをやめるのは useLoginPopup に任せる
      if (data.type === 'canceled') return;
      if (data.type === 'linked') {
        clearAuthReturnTo();
        stopWaiting();
        setMovingAuth({ provider: flow.provider, isLinking: true });
        startMoving(() => {
          router.refresh();
          setLinkResult(toLinkResult(data));
        });
        return;
      }
      if (!isNil(flow.linkFrom)) {
        setLinkResult(toLinkResult(data));
        return;
      }
      if (data.type !== 'success') {
        addMessage('danger', AUTH_FAILED_MESSAGE, LOGIN_OPERATION);
        return;
      }
      const savedReturnTo = window.sessionStorage.getItem(AUTH_RETURN_TO_KEY);
      clearAuthReturnTo();
      stopWaiting();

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
      setMovingAuth({ provider: flow.provider, isLinking: false });
      startMoving(() => {
        router.push(returnTo as Route);
        router.refresh();
      });
    };

    return () => {
      channel.close();
    };
  }, [router, addMessage, setLinkResult, stopWaiting, cancel]);

  return (
    <LoginProgressDialog
      auth={isMoving ? movingAuth : waitingAuth}
      isMoving={isMoving}
      onCancel={() => cancel()}
    />
  );
};
