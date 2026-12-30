import { isNil } from 'ramda';

import { isUserNameTakenError } from '@/db/helpers';
import { userFacingError } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { USER_NAME_TAKEN_MESSAGE } from '@/lib/profileFields';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'profile']);

/** プロフィールを保存する。使われているユーザーIDのときだけ、利用者に見せる文言の失敗を返す。 */
export const updateUserProfile = async (
  userId: string,
  input: { userName: string; nickname: string; bio: string | undefined },
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase
      .from('users')
      .update({
        user_name: input.userName,
        nickname: input.nickname,
        bio: input.bio ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      // 1行も更新できなかったことを失敗にするため、更新した行を受け取る
      .select('user_id')
      .single();

    if (isNil(error)) return ok(undefined);
    if (isUserNameTakenError(error)) {
      return err(userFacingError(USER_NAME_TAKEN_MESSAGE));
    }
    throw error;
  } catch (error) {
    logger.error`プロフィールの更新に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('プロフィールを更新できませんでした'));
  }
};
