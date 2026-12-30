import { isNil } from 'ramda';

import { selectCurrentUser, type UserRow } from './helpers';

import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

/**
 * ログイン中の本人の行を、公開しない列も含めて取得する。未登録なら null。
 * 本人かどうかは DB がログインの情報から決める。
 */
export const getCurrentUser = async (): Promise<Result<UserRow | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await selectCurrentUser(supabase).maybeSingle();

    if (!isNil(error)) return err(new Error(error.message));
    return ok(isNil(data) ? null : camelCaseKeys(data));
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('ユーザーを取得できませんでした'),
    );
  }
};
