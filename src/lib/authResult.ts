import type { AuthFlow } from './authFlow';

/** ログインの別ウィンドウから、アプリの画面へ結果を届けるチャンネル */
export const AUTH_CHANNEL = 'auth';
/** 同じタブの認証に失敗した印。戻った画面で1度だけ知らせる */
export const AUTH_FAILED_KEY = 'scenario-manager:auth-failed';

export const AUTH_FAILED_MESSAGE = 'ログインできませんでした';

/** ログインの操作の名前。始めた画面と、結果を受け取る部品が分かれているので共有する */
export const LOGIN_OPERATION = 'login';

/** 認証のコールバックが画面へ渡す結果 */
type AuthResult = {
  /** 始めたときの目印。読めなければ null */
  flow: AuthFlow | null;
} & AuthOutcome;

type AuthOutcome =
  | {
      type: 'success';
      redirectTo: string;
      isNewUser: boolean;
      nickname?: string;
    }
  | { type: 'canceled' }
  | { type: 'error' };

export type { AuthOutcome, AuthResult };
