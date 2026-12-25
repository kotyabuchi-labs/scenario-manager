'use client';

import { useCallback, useEffect, useState } from 'react';

import { AuthPromptDialog } from './AuthPromptDialog';
import { AuthPromptContext } from './authPromptContext';

import { useAuth } from '@/context';
import { useDiscordAuth } from '@/hooks/useDiscordAuth';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { VIEWER_UNAVAILABLE_MESSAGE } from '@/lib/authError';

import type { PropsWithChildren } from 'react';
import type { AuthPromptRequest } from './authPromptContext';

const VIEWER_CHECK_OPERATION = 'viewer-check';

export const AuthPromptProvider = ({ children }: PropsWithChildren) => {
  const [request, setRequest] = useState<AuthPromptRequest | null>(null);
  const { isAuthenticated, isNewUser, isUnavailable } = useAuth();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const { login } = useDiscordAuth();

  useEffect(() => {
    if (isAuthenticated || isNewUser) setRequest(null);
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
      else setRequest(nextRequest);
    },
    [isUnavailable, addMessage],
  );

  const isLoginNeeded =
    request?.isLoginExpired === true || (!isAuthenticated && !isNewUser);

  const handleContinue = () => {
    // 開いたままだと、失敗の知らせが案内の後ろに隠れる
    setRequest(null);
    login(request?.returnTo);
  };

  return (
    <AuthPromptContext value={openAuthPrompt}>
      {children}
      <AuthPromptDialog
        open={request !== null && isLoginNeeded}
        request={request}
        onClose={() => setRequest(null)}
        onContinue={handleContinue}
      />
    </AuthPromptContext>
  );
};
