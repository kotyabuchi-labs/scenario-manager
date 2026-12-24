import { unstable_rethrow } from 'next/navigation';
import { isNil } from 'ramda';

import { type CurrentAppUser, resolveCurrentAppUser } from '@/db/helpers';
import { isSignedOut, VIEWER_UNAVAILABLE_MESSAGE } from '@/lib/authError';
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
  unavailable: VIEWER_UNAVAILABLE_MESSAGE,
} as const satisfies Record<CurrentUserFailureReason, string>;

const FAILURE_STATUSES = {
  unauthenticated: 401,
  unregistered: 403,
  unavailable: 503,
} as const satisfies Record<CurrentUserFailureReason, number>;

const fail = (
  reason: CurrentUserFailureReason,
): Result<never, CurrentUserFailure> =>
  err({ reason, message: FAILURE_MESSAGES[reason] });

/**
 * ログイン中のアプリの利用者の ID と役割。確認できなければ、未ログイン・未登録・障害のどれかを返す。
 * 障害の原因はここでログに残すので、呼ぶ側では残さなくてよい。
 */
export const getCurrentViewer = async (): Promise<
  Result<CurrentAppUser, CurrentUserFailure>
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

    const result = await resolveCurrentAppUser(supabase);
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

/** ログイン中のアプリの利用者 ID。確認できない理由の分け方は getCurrentViewer と同じ。 */
export const getCurrentUserId = async (): Promise<
  Result<string, CurrentUserFailure>
> => {
  const viewer = await getCurrentViewer();
  return viewer.success ? ok(viewer.data.userId) : viewer;
};

/** Route Handler で、利用者を確認できなかった理由に応じたステータスを返す。 */
export const currentUserFailureResponse = ({
  reason,
  message,
}: CurrentUserFailure) =>
  Response.json({ error: message }, { status: FAILURE_STATUSES[reason] });

export type { CurrentUserFailure };
