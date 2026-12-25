'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import {
  DISCORD_DM_SAVE_FAILED_MESSAGE,
  discordDmEnabledSchema,
  PROFILE_SAVE_FAILED_MESSAGE,
  type ProfileFormValues,
  profileFormSchema,
} from './_components/schema';
import { saveDiscordDmPreference, updateUserProfile } from './adapter';

import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { USER_NAME_TAKEN_MESSAGE } from '@/lib/profileFields';
import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

const logger = getAppLogger(['app', 'profile']);

/**
 * ログイン中の本人のプロフィールを更新する。
 * 原因の入力欄が分かる失敗は field も返し、画面はその欄の下にエラーを出す。
 */
export const updateProfile = async (
  input: ProfileFormValues,
): Promise<Result<void, SaveFailure & { field?: 'userName' }>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const parsed = profileFormSchema.safeParse(input);
  if (!parsed.success) {
    return err({
      message: parsed.error.issues[0]?.message ?? PROFILE_SAVE_FAILED_MESSAGE,
    });
  }

  const { userName, nickname, bio } = parsed.data;
  const updated = await updateUserProfile(user.data, {
    userName,
    nickname,
    bio: bio || undefined,
  });
  if (!updated.success) {
    const failure = toActionFailure(updated.error, PROFILE_SAVE_FAILED_MESSAGE);
    return err(
      failure.message === USER_NAME_TAKEN_MESSAGE
        ? { ...failure, field: 'userName' as const }
        : failure,
    );
  }

  revalidatePath('/profile');
  revalidatePath(`/users/${user.data}`);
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
