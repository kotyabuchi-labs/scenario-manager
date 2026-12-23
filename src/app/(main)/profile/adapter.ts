import { isNil } from 'ramda';

import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { UserRow } from '@/db/helpers';

/**
 * Supabase Auth UID でユーザーを取得する
 */
export const getUserByAuthUserId = async (
  authUserId: string,
): Promise<Result<UserRow | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .maybeSingle();

    if (error) {
      return err(new Error(error.message));
    }

    return ok(data ? camelCaseKeys(data) : null);
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('ユーザーの取得に失敗しました'),
    );
  }
};

/**
 * ユーザープロフィールを更新する
 */
export const updateUserProfile = async (
  userId: string,
  input: { userName: string; nickname: string; bio: string | undefined },
): Promise<Result<UserRow>> => {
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
      return err(new Error('このユーザーIDは既に使用されています'));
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
      .select()
      .single();

    if (error) {
      return err(new Error(error.message));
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
