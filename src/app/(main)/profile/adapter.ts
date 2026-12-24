import { isNil } from 'ramda';

import { USER_NAME_TAKEN_MESSAGE } from './_components/schema';

import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { UserRow } from '@/db/helpers';

/** PostgreSQL の一意制約違反 */
const UNIQUE_VIOLATION_CODE = '23505';
/** users.user_name の一意制約（supabase/migrations/0000） */
const USER_NAME_UNIQUE_CONSTRAINT = 'users_user_name_unique';

/**
 * ユーザープロフィールを更新する
 */
export const updateUserProfile = async (
  userId: string,
  input: { userName: string; nickname: string; bio: string | undefined },
): Promise<Result<Pick<UserRow, 'userName' | 'nickname' | 'bio'>>> => {
  try {
    const supabase = await createDbClient();

    // userNameの重複チェック（自分以外で同じuserNameがないか）
    const { data: existingUser } = await supabase
      .from('users')
      .select('user_id')
      .eq('user_name', input.userName)
      .neq('user_id', userId)
      .maybeSingle();

    if (existingUser) {
      return err(new Error(USER_NAME_TAKEN_MESSAGE));
    }

    const { data: updated, error } = await supabase
      .from('users')
      .update({
        user_name: input.userName,
        nickname: input.nickname,
        bio: input.bio ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .select('user_name, nickname, bio')
      .single();

    if (error) {
      // 上の確認のあとに取られた場合は、一意制約がはじく
      const isUserNameTaken =
        error.code === UNIQUE_VIOLATION_CODE &&
        error.message.includes(USER_NAME_UNIQUE_CONSTRAINT);
      return err(
        new Error(isUserNameTaken ? USER_NAME_TAKEN_MESSAGE : error.message),
      );
    }

    if (!updated) {
      return err(new Error('ユーザーが見つかりません'));
    }

    return ok(camelCaseKeys(updated));
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('プロフィールの更新に失敗しました'),
    );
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
      e instanceof Error ? e : new Error('通知の設定の保存に失敗しました'),
    );
  }
};
