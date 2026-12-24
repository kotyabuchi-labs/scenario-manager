'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import {
  DISCORD_DM_SAVE_FAILED_MESSAGE,
  discordDmEnabledSchema,
  type ProfileFormValues,
  profileFormSchema,
  USER_NAME_TAKEN_MESSAGE,
} from './_components/schema';
import { saveDiscordDmPreference, updateUserProfile } from './adapter';

import { getCurrentUser } from '@/db/currentUser';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'profile']);
const UPDATE_FAILED_MESSAGE = 'プロフィールの更新に失敗しました';

/**
 * ユーザープロフィールを更新する。
 * アクションの失敗はメッセージを持つオブジェクトでクライアントに返す。
 * 原因の入力欄が分かる失敗は field も返し、画面はその欄の下にエラーを出す。
 */
export const updateProfile = async (
  input: ProfileFormValues,
): Promise<Result<void, { message: string; field?: 'userName' }>> => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (isNil(authUser)) {
    return err({ message: '認証されていません' });
  }

  const userResult = await getCurrentUser();
  if (!userResult.success) {
    logger.error`利用者の取得に失敗しました: ${userResult.error}`;
    return err({ message: UPDATE_FAILED_MESSAGE });
  }
  if (isNil(userResult.data)) {
    return err({ message: 'ユーザーが見つかりません' });
  }

  const parsed = profileFormSchema.safeParse({
    userName: input.userName,
    nickname: input.nickname,
    bio: input.bio ?? '',
  });
  if (!parsed.success) {
    return err({
      message: parsed.error.issues[0]?.message ?? 'バリデーションエラー',
    });
  }

  const updateResult = await updateUserProfile(userResult.data.userId, {
    userName: parsed.data.userName,
    nickname: parsed.data.nickname,
    bio: parsed.data.bio || undefined,
  });
  if (!updateResult.success) {
    const { message } = updateResult.error;
    if (message === USER_NAME_TAKEN_MESSAGE) {
      return err({ message, field: 'userName' });
    }
    // DB のエラー文は利用者に出さず、ログにだけ残す
    logger.error`プロフィールの更新に失敗しました: ${updateResult.error}`;
    return err({ message: UPDATE_FAILED_MESSAGE });
  }

  revalidatePath('/profile');
  revalidatePath(`/users/${userResult.data.userId}`);
  return ok(undefined);
};

/** Discord DM通知を受け取るかを、ログイン中の本人の設定として保存する。 */
export const updateDiscordDmPreference = async (
  enabled: boolean,
): Promise<Result<void, { message: string }>> => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (isNil(authUser)) {
    return err({ message: '認証されていません' });
  }

  const parsed = discordDmEnabledSchema.safeParse(enabled);
  if (!parsed.success) {
    return err({ message: DISCORD_DM_SAVE_FAILED_MESSAGE });
  }

  const saved = await saveDiscordDmPreference(parsed.data);
  if (!saved.success) {
    logger.error`Discord DM通知の設定を保存できませんでした: ${saved.error}`;
    return err({ message: DISCORD_DM_SAVE_FAILED_MESSAGE });
  }

  revalidatePath('/profile');
  return ok(undefined);
};
