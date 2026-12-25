import type { AuthPromptRequest } from './authPromptContext';

/**
 * 画面を開いたあとにログインが切れていて保存できなかったときの、ログインの案内の中身。useAuthPrompt の関数に渡す。
 * summary には「〇〇できませんでした」を渡す。
 */
export const createLoginExpiredRequest = (
  summary: string,
  {
    isInputKept,
    finalFocusRef,
  }: { isInputKept: boolean } & Pick<AuthPromptRequest, 'finalFocusRef'>,
): AuthPromptRequest => {
  const kept = isInputKept ? '入力した内容は残っています。' : '';
  return {
    message: `ログインが切れたため、${summary}。${kept}ログインしてから、もう一度お試しください。`,
    isLoginExpired: true,
    finalFocusRef,
  };
};
