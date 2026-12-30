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

/** ログイン中の本人の、Discord DM通知の受信設定と回答日時を保存する。対象の行は DB が本人から決める。 */
export const saveDiscordDmPreference = async (
  enabled: boolean,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc('set_current_user_discord_dm', {
      p_enabled: enabled,
    });
    return isNil(error) ? ok(undefined) : err(new Error(error.message));
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('通知の設定を保存できませんでした'),
    );
  }
};
