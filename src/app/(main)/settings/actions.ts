'use server';

import { revalidatePath } from 'next/cache';

import {
  DISCORD_DM_SAVE_FAILED_MESSAGE,
  discordDmEnabledSchema,
} from './_components/schema';
import { saveDiscordDmPreference } from './adapter';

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
    return err({ message: DISCORD_DM_SAVE_FAILED_MESSAGE });
  }

  const saved = await saveDiscordDmPreference(parsed.data);
  if (!saved.success) {
    logger.error`Discord DM通知の設定を保存できませんでした: ${saved.error}`;
    return err({ message: DISCORD_DM_SAVE_FAILED_MESSAGE });
  }

  revalidatePath('/settings');
  return ok(undefined);
};
