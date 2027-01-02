import { z } from 'zod';

import { type AuthFlow, authFlowSchema } from './authFlow';

/** ログインの別ウィンドウから、アプリの画面へ結果を届けるチャンネル */
export const AUTH_CHANNEL = 'auth';
/** 同じタブの認証に失敗した印。戻った画面で1度だけ知らせる */
export const AUTH_FAILED_KEY = 'scenario-manager:auth-failed';
/** 同じタブで終えた連携の結果。戻った画面で1度だけ使う */
export const AUTH_LINK_RESULT_KEY = 'scenario-manager:auth-link-result';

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
  | { type: 'error' }
  /** ログイン中の利用者に、ログイン方法を足せた */
  | { type: 'linked' }
  /** 連携しようとしたアカウントが、別の利用者につながっている */
  | { type: 'conflict' };

const storedLinkResultSchema = z.object({
  type: z.enum(['linked', 'conflict', 'canceled', 'error']),
  flow: authFlowSchema,
});

/** 同じタブで終えた連携の結果を読む。壊れていれば、失敗したことだけを返す */
export const parseStoredLinkResult = (
  stored: string,
): z.infer<typeof storedLinkResultSchema> | { type: 'error'; flow: null } => {
  try {
    return storedLinkResultSchema.parse(JSON.parse(stored));
  } catch {
    return { type: 'error', flow: null };
  }
};

export type { AuthOutcome, AuthResult };
