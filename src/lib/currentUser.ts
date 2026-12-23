import {
  isAuthApiError,
  isAuthSessionMissingError,
} from '@supabase/supabase-js';
import { unstable_rethrow } from 'next/navigation';
import { isNil } from 'ramda';

import { resolveCurrentAppUserIdByAuthUid } from '@/db/helpers';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'auth']);

type CurrentUserFailureReason =
  | 'unauthenticated'
  | 'unregistered'
  | 'unavailable';

/**
 * 利用者を確認できなかった理由。
 * Server Action が Error を返すと本番では文言が画面に届かないので、素のオブジェクトにする。
 */
type CurrentUserFailure = {
  reason: CurrentUserFailureReason;
  message: string;
};

// 文言の正本は requirements-auth-viewer.md の 7
const FAILURE_MESSAGES = {
  unauthenticated: 'ログインが必要です',
  unregistered:
    'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
  unavailable: '利用者を確認できませんでした。時間をおいて再度お試しください',
} as const satisfies Record<CurrentUserFailureReason, string>;

const FAILURE_STATUSES = {
  unauthenticated: 401,
  unregistered: 403,
  unavailable: 503,
} as const satisfies Record<CurrentUserFailureReason, number>;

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
const isSignedOut = (error: unknown) =>
  isAuthSessionMissingError(error) ||
  (isAuthApiError(error) && SIGNED_OUT_CODES.has(error.code));

const fail = (
  reason: CurrentUserFailureReason,
): Result<never, CurrentUserFailure> =>
  err({ reason, message: FAILURE_MESSAGES[reason] });

/**
 * ログイン中のアプリの利用者 ID。確認できなければ、未ログイン・未登録・障害のどれかを返す。
 * 障害の原因はここでログに残すので、呼ぶ側では残さなくてよい。
 */
export const getCurrentUserId = async (): Promise<
  Result<string, CurrentUserFailure>
> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (isNil(user)) {
      if (isSignedOut(error)) return fail('unauthenticated');
      logger.error`認証の問い合わせに失敗しました: ${error}`;
      return fail('unavailable');
    }

    const result = await resolveCurrentAppUserIdByAuthUid(supabase, user.id);
    if (!result.success) {
      logger.error`利用者情報の取得に失敗しました: ${result.error}`;
      return fail('unavailable');
    }
    return isNil(result.data) ? fail('unregistered') : ok(result.data);
  } catch (error) {
    // cookies() などが投げる Next.js の合図は、障害ではないので投げ直す
    unstable_rethrow(error);
    logger.error`利用者の確認で例外が発生しました: ${error}`;
    return fail('unavailable');
  }
};

/** Route Handler で、利用者を確認できなかった理由に応じたステータスを返す。 */
export const currentUserFailureResponse = ({
  reason,
  message,
}: CurrentUserFailure) =>
  Response.json({ error: message }, { status: FAILURE_STATUSES[reason] });

export type { CurrentUserFailure };
