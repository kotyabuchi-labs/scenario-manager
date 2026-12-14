'use server';

import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { signupFormSchema, signupStep2Schema } from './schema';

import { getAppLogger } from '@/lib/logger';
import { deleteAvatar, syncDiscordAvatar } from '@/lib/storage/discordAvatar';
import { getDiscordAccountIdFromAuthUser } from '@/lib/supabase/discordAuth';
import { createClient } from '@/lib/supabase/server';

import type { SignupFormValues, SignupStep2Input } from './schema';

const logger = getAppLogger(['app', 'auth']);
const REGISTRATION_FAILED_MESSAGE = 'ユーザー登録に失敗しました';
/** PostgreSQL の一意制約違反 */
const UNIQUE_VIOLATION_CODE = '23505';
/** users.user_name の一意制約（supabase/migrations/0000） */
const USER_NAME_UNIQUE_CONSTRAINT = 'users_user_name_unique';
const registerUserSchema = signupFormSchema.extend(signupStep2Schema.shape);

type RegisterUserResult =
  | { success: true; userId: string }
  | { success: false; error: string; field?: 'userName' };

export const registerUser = async (
  input: SignupFormValues & SignupStep2Input,
): Promise<RegisterUserResult> => {
  const parsed = registerUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? REGISTRATION_FAILED_MESSAGE,
    };
  }

  const { userName, nickname, bio, favoriteScenarios } = parsed.data;

  try {
    const supabase = await createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (isNil(authUser)) {
      return { success: false, error: '認証されていません' };
    }

    const userId = ulid();
    const avatarUrl: unknown = authUser.user_metadata?.avatar_url;
    const discordAvatarUrl = typeof avatarUrl === 'string' ? avatarUrl : null;
    // アイコンを写せなくても登録は止めず、Discord の URL のまま入れる（次のログインで写し直す）
    const avatar = await syncDiscordAvatar({
      userId,
      discordAvatarUrl,
      currentImage: null,
    });
    const image = avatar.success ? avatar.data : discordAvatarUrl;

    const { error } = await supabase.from('users').insert({
      user_id: userId,
      auth_user_id: authUser.id,
      discord_account_id: getDiscordAccountIdFromAuthUser(authUser),
      user_name: userName,
      nickname,
      bio: bio || null,
      favorite_scenarios: favoriteScenarios || null,
      image,
    });

    if (!isNil(error)) {
      if (!isNil(image)) await deleteAvatar(image, userId);
      // ユーザーIDの一意制約だけを欄のエラーにする（auth_user_id などの重複は登録済みの扱いで、固定文にする）
      if (
        error.code === UNIQUE_VIOLATION_CODE &&
        error.message.includes(USER_NAME_UNIQUE_CONSTRAINT)
      ) {
        return {
          success: false,
          error: 'このユーザーIDは既に使用されています',
          field: 'userName',
        };
      }
      logger.error`ユーザー登録時にDBエラーが発生しました: ${error}`;
      return { success: false, error: REGISTRATION_FAILED_MESSAGE };
    }

    return { success: true, userId };
  } catch (error) {
    logger.error`ユーザー登録時に例外が発生しました: ${error}`;
    return { success: false, error: REGISTRATION_FAILED_MESSAGE };
  }
};
