/** ログインの別ウィンドウから、アプリの画面へ結果を届けるチャンネル */
export const AUTH_CHANNEL = 'auth';
/** 同じタブの認証に失敗した印。戻った画面で1度だけ知らせる */
export const AUTH_FAILED_KEY = 'scenario-manager:auth-failed';

export const AUTH_FAILED_MESSAGE =
  'ログインに失敗しました。もう一度お試しください。';

/** 認証のコールバックが画面へ渡す結果 */
type AuthResult =
  | {
      type: 'success';
      redirectTo: string;
      isNewUser: boolean;
      nickname?: string;
    }
  | { type: 'canceled' }
  | { type: 'error' };

export type { AuthResult };
