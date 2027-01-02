import { cache } from 'react';
import { isNil } from 'ramda';

import { getCurrentUser } from '@/db/currentUser';
import { isAuthUnavailable } from '@/lib/authError';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

const logger = getAppLogger(['app', 'auth']);

/**
 * ログイン中の本人の行と認証の情報を取得する。
 * 未ログインなら `guest`、初回の登録を終えていなければ `unregistered`、確認できなければ `unavailable` を返す。
 * 障害の原因はここでログに残すので、呼ぶ側では残さなくてよい。
 *
 * 共通の外枠とページのどちらでも要るので、1回の画面の描画の中では結果を使い回す。
 * Server Action と Route Handler では、呼ぶたびに確かめる。
 */
export const getOwnProfile = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (isAuthUnavailable(error)) {
    logger.error`認証の問い合わせに失敗しました: ${error}`;
    return { status: 'unavailable', error } as const;
  }
  if (isNil(authUser)) return { status: 'guest' } as const;

  const result = await getCurrentUser(supabase);
  if (!result.success) {
    logger.error`利用者情報の取得に失敗しました: ${result.error}`;
    return { status: 'unavailable', error: result.error } as const;
  }
  if (isNil(result.data)) return { status: 'unregistered', authUser } as const;

  return { status: 'registered', user: result.data, authUser } as const;
});
