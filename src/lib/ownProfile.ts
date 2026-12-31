import { isNil } from 'ramda';

import { getCurrentUser } from '@/db/currentUser';
import { isAuthUnavailable } from '@/lib/authError';
import { createClient } from '@/lib/supabase/server';

/**
 * ログイン中の本人の行と認証の情報を、設定の画面に出すために取得する。
 * 未ログインなら `guest`、初回の登録を終えていなければ `unregistered` を返す。確認できなければ例外にし、取得の失敗の画面を出す。
 */
export const getOwnProfile = async () => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (isAuthUnavailable(error)) throw error;
  if (isNil(authUser)) return { status: 'guest' } as const;

  const result = await getCurrentUser();
  if (!result.success) throw result.error;
  if (isNil(result.data)) return { status: 'unregistered' } as const;

  return { status: 'registered', user: result.data, authUser } as const;
};
