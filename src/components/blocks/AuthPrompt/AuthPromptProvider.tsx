'use client';

import { useCallback, useEffect, useState } from 'react';

import { AuthPromptDialog } from './AuthPromptDialog';
import { AuthPromptContext } from './authPromptContext';
import { findSubmitButton } from './findSubmitButton';

import { useAuth } from '@/context';
import { useLogin } from '@/hooks/useLogin';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { VIEWER_UNAVAILABLE_MESSAGE } from '@/lib/authError';

import type { PropsWithChildren } from 'react';
import type { LoginProvider } from '@/lib/loginProvider';
import type { AuthPromptRequest } from './authPromptContext';

const VIEWER_CHECK_OPERATION = 'viewer-check';

export const AuthPromptProvider = ({ children }: PropsWithChildren) => {
  const [isOpen, setIsOpen] = useState(false);
  // 閉じる動きの間も文とフォーカスの戻り先が要るので、閉じても残す
  const [request, setRequest] = useState<AuthPromptRequest | null>(null);
  const { isAuthenticated, isNewUser, isUnavailable } = useAuth();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const { login } = useLogin();

  useEffect(() => {
    if (isAuthenticated || isNewUser) setIsOpen(false);
  }, [isAuthenticated, isNewUser]);

  // 確認できたあとの操作はここを通らないので、確認できた時点で前の失敗を消す
  useEffect(() => {
    if (!isUnavailable) clearOperation(VIEWER_CHECK_OPERATION);
  }, [isUnavailable, clearOperation]);

  const openAuthPrompt = useCallback(
    (nextRequest: AuthPromptRequest) => {
      // ログイン済みかもしれない人に、ログインを案内しない
      if (isUnavailable)
        addMessage(
          'danger',
          VIEWER_UNAVAILABLE_MESSAGE,
          VIEWER_CHECK_OPERATION,
        );
      else {
        setRequest({
          ...nextRequest,
          finalFocusRef:
            nextRequest.finalFocusRef ??
            (nextRequest.isLoginExpired === true
              ? { current: findSubmitButton(document.activeElement) }
              : undefined),
        });
        setIsOpen(true);
      }
    },
    [isUnavailable, addMessage],
  );

  const isLoginNeeded =
    request?.isLoginExpired === true || (!isAuthenticated && !isNewUser);

  const handleSelect = (provider: LoginProvider) => {
    // 開いたままだと、失敗の知らせが案内の後ろに隠れる
    setIsOpen(false);
    login(provider, request?.returnTo);
  };

  return (
    // 台帳の抽出器は <Context value> の中身を追えないので、Provider で書く
    <AuthPromptContext.Provider value={openAuthPrompt}>
      {children}
      <AuthPromptDialog
        open={isOpen && isLoginNeeded}
        request={request}
        onClose={() => setIsOpen(false)}
        onSelect={handleSelect}
      />
    </AuthPromptContext.Provider>
  );
};
