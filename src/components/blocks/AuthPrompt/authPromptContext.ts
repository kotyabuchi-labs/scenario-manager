'use client';

import { createContext, useContext } from 'react';

type AuthPromptRequest = {
  message: string;
  returnTo?: string;
  /** 画面を開いたあとにログインが切れた。画面はログイン中のつもりなので、ログイン中でも案内を開く */
  isLoginExpired?: boolean;
};

type OpenAuthPrompt = (request: AuthPromptRequest) => void;

export const AuthPromptContext = createContext<OpenAuthPrompt>(() => {});

export const useAuthPrompt = () => useContext(AuthPromptContext);

export type { AuthPromptRequest };
