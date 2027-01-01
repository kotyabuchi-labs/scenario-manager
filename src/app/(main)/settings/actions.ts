'use server';

import { revalidatePath } from 'next/cache';

import {
  type DiscordDmKindInput,
  discordDmEnabledSchema,
  discordDmKindSchema,
  NOTIFICATION_SAVE_FAILED_MESSAGE,
} from './_components/schema';
import { saveDiscordDmPreference, saveNotificationKind } from './adapter';

import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

const logger = getAppLogger(['app', 'settings']);

/** Discord DM通知を受け取るかを、ログイン中の本人の設定として保存する。 */
export const updateDiscordDmPreference = async (
  enabled: boolean,
): Promise<Result<void, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const parsed = discordDmEnabledSchema.safeParse(enabled);
  if (!parsed.success) {
    return err({ message: NOTIFICATION_SAVE_FAILED_MESSAGE });
  }

  const saved = await saveDiscordDmPreference(parsed.data);
  if (!saved.success) {
    logger.error`Discord DM通知の設定を保存できませんでした: ${saved.error}`;
    return err({ message: NOTIFICATION_SAVE_FAILED_MESSAGE });
  }

  revalidatePath('/settings');
  return ok(undefined);
};

/** Discord DM通知の1つの種類を受け取るかを、ログイン中の本人の設定として保存する。 */
export const updateDiscordDmKind = async (
  input: DiscordDmKindInput,
): Promise<Result<void, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const parsed = discordDmKindSchema.safeParse(input);
  if (!parsed.success) {
    return err({ message: NOTIFICATION_SAVE_FAILED_MESSAGE });
  }

  const saved = await saveNotificationKind(
    user.data,
    'DISCORD_DM',
    parsed.data,
  );
  if (!saved.success) {
    logger.error`Discord DM通知の種類の設定を保存できませんでした: ${saved.error}`;
    return err({ message: NOTIFICATION_SAVE_FAILED_MESSAGE });
  }

  revalidatePath('/settings');
  return ok(undefined);
};
