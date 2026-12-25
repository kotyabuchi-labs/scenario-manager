'use client';

import { createContext, useContext } from 'react';

import type { RefObject } from 'react';

type AuthPromptRequest = {
  message: string;
  returnTo?: string;
  /** 画面を開いたあとにログインが切れた。画面はログイン中のつもりなので、ログイン中でも案内を開く */
  isLoginExpired?: boolean;
  /** 案内を閉じたあとのフォーカスの戻り先。押したボタンが保存中に外れる・押せなくなる画面で渡す */
  finalFocusRef?: RefObject<HTMLElement | null> | undefined;
};

type OpenAuthPrompt = (request: AuthPromptRequest) => void;

export const AuthPromptContext = createContext<OpenAuthPrompt>(() => {});

export const useAuthPrompt = () => useContext(AuthPromptContext);

export type { AuthPromptRequest };
