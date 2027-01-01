'use client';

import { createContext, useContext } from 'react';

import type { RefObject } from 'react';

type AuthPromptRequest = {
  /** ログインが要る理由。「ログイン」を押して開くときは渡さない */
  message?: string;
  returnTo?: string;
  /** 画面を開いたあとにログインが切れた。画面はログイン中のつもりなので、ログイン中でも案内を開く */
  isLoginExpired?: boolean;
  /**
   * 案内を閉じたあとのフォーカスの戻り先。押したボタンが保存中に外れる・押せなくなる画面で渡す。
   * 渡さなければ押したボタンに戻り、入力欄から送信していれば、そのフォームの送信のボタンに移る。
   */
  finalFocusRef?: RefObject<HTMLElement | null> | undefined;
};

type OpenAuthPrompt = (request: AuthPromptRequest) => void;

export const AuthPromptContext = createContext<OpenAuthPrompt>(() => {});

export const useAuthPrompt = () => useContext(AuthPromptContext);

export type { AuthPromptRequest };
