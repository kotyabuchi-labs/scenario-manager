import {
  isAuthApiError,
  isAuthSessionMissingError,
} from '@supabase/supabase-js';
import { isNil } from 'ramda';

// ログインが無い・切れていることを表す Supabase Auth のエラーコード。
// session_not_found は SDK が AuthSessionMissingError に変えて返す
const SIGNED_OUT_CODES: ReadonlySet<string | undefined> = new Set([
  'bad_jwt',
  'no_authorization',
  'refresh_token_already_used',
  'refresh_token_not_found',
  'session_expired',
  'user_not_found',
]);

/** 未ログインと確認できた失敗だけを拾う。通信や認証サーバーの障害は含めない。 */
export const isSignedOut = (error: unknown) =>
  isAuthSessionMissingError(error) ||
  (isAuthApiError(error) && SIGNED_OUT_CODES.has(error.code));

/** ログインしているかどうかを確認できなかった失敗か。 */
export const isAuthUnavailable = (error: unknown) =>
  !isNil(error) && !isSignedOut(error);

export const VIEWER_UNAVAILABLE_TITLE = '利用者を確認できませんでした';

/** 利用者を確認できなかったときの文言。正本は requirements-auth-viewer.md の 7 */
export const VIEWER_UNAVAILABLE_MESSAGE = `${VIEWER_UNAVAILABLE_TITLE}。時間をおいて再度お試しください`;
