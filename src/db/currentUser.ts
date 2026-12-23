import { isNil } from 'ramda';

import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { UserRow } from './helpers';

/**
 * ログイン中の本人の行を、公開しない列も含めて取得する。未登録なら null。
 * 本人かどうかは DB がログインの情報から決める。
 */
export const getCurrentUser = async (): Promise<Result<UserRow | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .rpc('get_current_user')
      .maybeSingle();

    if (!isNil(error)) return err(new Error(error.message));
    return ok(isNil(data) ? null : camelCaseKeys(data));
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('ユーザーの取得に失敗しました'),
    );
  }
};
