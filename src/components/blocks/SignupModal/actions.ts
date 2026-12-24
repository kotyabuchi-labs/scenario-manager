'use server';

import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { registerUserSchema } from './schema';

import { isUserNameTakenError } from '@/db/helpers';
import { getAppLogger } from '@/lib/logger';
import { USER_NAME_TAKEN_MESSAGE } from '@/lib/profileFields';
import { deleteAvatar, syncDiscordAvatar } from '@/lib/storage/discordAvatar';
import { createClient } from '@/lib/supabase/server';

import type { RegisterUserInput } from './schema';

const logger = getAppLogger(['app', 'auth']);
const REGISTRATION_FAILED_MESSAGE = 'ユーザー登録に失敗しました';
type RegisterUserResult =
  | { success: true; userId: string }
  | { success: false; error: string; field?: 'userName' };

export const registerUser = async (
  input: RegisterUserInput,
): Promise<RegisterUserResult> => {
  const parsed = registerUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? REGISTRATION_FAILED_MESSAGE,
    };
  }

  const { userName, nickname, bio, favoriteScenarios, discordDmEnabled } =
    parsed.data;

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
    // アイコンを写せなくても登録は止めず、画像なしで登録する（次のログインで写し直す）
    const avatar = await syncDiscordAvatar({
      userId,
      discordAvatarUrl,
      currentImage: null,
    });
    const image = avatar.success ? avatar.data : null;

    const { error } = await supabase.rpc('register_current_user', {
      p_user_id: userId,
      p_user_name: userName,
      p_nickname: nickname,
      p_dm_enabled: discordDmEnabled,
      ...(bio && { p_bio: bio }),
      ...(favoriteScenarios && { p_favorite_scenarios: favoriteScenarios }),
      ...(!isNil(image) && { p_image: image }),
    });

    if (!isNil(error)) {
      if (!isNil(image)) await deleteAvatar(image, userId);
      // ユーザーIDの一意制約だけを欄のエラーにする（auth_user_id などの重複は登録済みの扱いで、固定文にする）
      if (isUserNameTakenError(error)) {
        return {
          success: false,
          error: USER_NAME_TAKEN_MESSAGE,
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
