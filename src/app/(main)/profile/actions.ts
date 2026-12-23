'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import {
  DISCORD_DM_SAVE_FAILED_MESSAGE,
  discordDmEnabledSchema,
  type ProfileFormValues,
  profileFormSchema,
} from './_components/schema';
import { saveDiscordDmPreference, updateUserProfile } from './adapter';

import { getCurrentUser } from '@/db/currentUser';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'profile']);

/**
 * ユーザープロフィールを更新する。
 * アクションの失敗はメッセージを持つオブジェクトでクライアントに返す。
 */
export const updateProfile = async (
  input: ProfileFormValues,
): Promise<Result<void, { message: string }>> => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (isNil(authUser)) {
    return err({ message: '認証されていません' });
  }

  const userResult = await getCurrentUser();
  if (!userResult.success) {
    return err({ message: userResult.error.message });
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
    return err({ message: updateResult.error.message });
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
