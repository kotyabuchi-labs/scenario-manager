'use server';

import { cookies } from 'next/headers';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import {
  LEAVE_SIGNUP_FAILED_MESSAGE,
  REGISTRATION_FAILED_MESSAGE,
  registerUserSchema,
} from './schema';

import { isUserNameTakenError, selectCurrentUser } from '@/db/helpers';
import { isAuthUnavailable } from '@/lib/authError';
import { DISCORD_LOGIN_MARKER_NAME } from '@/lib/discordLoginMarker';
import { getAppLogger } from '@/lib/logger';
import { USER_NAME_TAKEN_MESSAGE, userNameSchema } from '@/lib/profileFields';
import { deleteAvatar, syncDiscordAvatar } from '@/lib/storage/discordAvatar';
import { createClient, createDbClient } from '@/lib/supabase/server';
import { getDiscordAccount } from '@/lib/supabase/signupAccount';
import { err, ok, type Result } from '@/types/result';

import type { z } from 'zod';
import type { ActionFailure } from '@/lib/actionFailure';
import type { RegisterUserInput } from './schema';

const logger = getAppLogger(['app', 'auth']);

/** 送り直した登録が、途切れた1回目で済んでいれば、その利用者の ID を返す。 */
const findRegisteredUserId = async (
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: z.infer<typeof registerUserSchema>,
) => {
  const { data, error } = await selectCurrentUser(supabase)
    .select(
      'user_id, user_name, nickname, bio, favorite_scenarios, discord_dm_enabled',
    )
    .maybeSingle();
  if (!isNil(error)) throw error;
  const isSameInput =
    data?.user_name === input.userName &&
    data.nickname === input.nickname &&
    (data.bio ?? '') === input.bio &&
    (data.favorite_scenarios ?? '') === input.favoriteScenarios &&
    data.discord_dm_enabled === input.discordDmEnabled;
  return isSameInput ? data.user_id : null;
};

/** ユーザーIDを、ほかの利用者が使っていないか。登録のときの重複の判定は registerUser が行う。 */
export const checkUserNameAvailability = async (
  userName: string,
): Promise<Result<boolean, null>> => {
  const parsed = userNameSchema.safeParse(userName);
  if (!parsed.success) return err(null);

  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('users')
      .select('user_id')
      .eq('user_name', parsed.data)
      .maybeSingle();
    if (!isNil(error)) throw error;
    return ok(isNil(data));
  } catch (error) {
    logger.error`ユーザーIDの確認に失敗しました: ${error}`;
    return err(null);
  }
};

/**
 * ログイン中の本人を利用者として登録し、利用者の ID を返す。
 * 応答が届かずに送り直したもの（isResend）は、同じ内容の登録が済んでいれば成功にする。
 */
export const registerUser = async (
  input: RegisterUserInput,
  isResend: boolean,
): Promise<Result<string, ActionFailure & { field?: 'userName' }>> => {
  const parsed = registerUserSchema.safeParse(input);
  if (!parsed.success) {
    return err({
      message: parsed.error.issues[0]?.message ?? REGISTRATION_FAILED_MESSAGE,
    });
  }

  const { userName, nickname, bio, favoriteScenarios, discordDmEnabled } =
    parsed.data;

  try {
    const supabase = await createClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (isAuthUnavailable(authError)) throw authError;
    if (isNil(authUser)) {
      return err({
        message: `${REGISTRATION_FAILED_MESSAGE}。ログインが必要です`,
      });
    }

    const userId = ulid();
    // アイコンを写せなくても登録は止めず、画像なしで登録する（次のログインで写し直す）
    const avatar = await syncDiscordAvatar({
      userId,
      discordAvatarUrl: getDiscordAccount(authUser)?.avatarUrl ?? null,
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
      const registeredUserId = isResend
        ? await findRegisteredUserId(supabase, parsed.data)
        : null;
      if (!isNil(registeredUserId)) return ok(registeredUserId);
      // ユーザーIDの一意制約だけを欄のエラーにする（auth_user_id などの重複は登録済みの扱いで、固定文にする）
      if (isUserNameTakenError(error)) {
        return err({ message: USER_NAME_TAKEN_MESSAGE, field: 'userName' });
      }
      logger.error`ユーザー登録時にDBエラーが発生しました: ${error}`;
      return err({ message: REGISTRATION_FAILED_MESSAGE });
    }

    return ok(userId);
  } catch (error) {
    logger.error`ユーザー登録時に例外が発生しました: ${error}`;
    return err({ message: REGISTRATION_FAILED_MESSAGE });
  }
};

/**
 * 登録をやめて、ログインしていない状態に戻す。
 * 認証の記録も消し、使っていたアカウントをあとから別の利用者に連携できるようにする。途中で失敗しても、もう一度呼べば続きから片付く。
 */
export const leaveSignup = async (): Promise<Result<void, ActionFailure>> => {
  try {
    const supabase = await createClient();
    const { error: discardError } = await supabase.rpc(
      'discard_current_unregistered_account',
    );
    if (!isNil(discardError)) throw discardError;
    const { error: signOutError } = await supabase.auth.signOut();
    if (!isNil(signOutError)) throw signOutError;
    const cookieStore = await cookies();
    cookieStore.delete(DISCORD_LOGIN_MARKER_NAME);
    return ok(undefined);
  } catch (error) {
    logger.error`登録をやめる処理に失敗しました: ${error}`;
    return err({ message: LEAVE_SIGNUP_FAILED_MESSAGE });
  }
};
