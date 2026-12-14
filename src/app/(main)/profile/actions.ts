'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import {
  type ProfileFormValues,
  profileFormSchema,
} from './_components/schema';
import { getUserByAuthUserId, updateUserProfile } from './adapter';

import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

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

  const userResult = await getUserByAuthUserId(authUser.id);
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
