'use server';

import { revalidatePath } from 'next/cache';

import { setFavorite, togglePlayed } from './adapter';
import { FAVORITE_ERROR_MESSAGE, PLAYED_ERROR_MESSAGE } from './messages';

import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

const logger = getAppLogger(['app', 'scenarios']);

/**
 * 操作時点の認証情報で、指定されたお気に入り状態を保存する。
 */
export const setFavoriteForCurrentUserAction = async (
  scenarioId: string,
  isFavorite: boolean,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  const result = await setFavorite(scenarioId, viewer.data, isFavorite);
  if (!result.success) {
    logger.error`お気に入りを保存できませんでした: ${result.error}`;
    return err({ message: FAVORITE_ERROR_MESSAGE });
  }

  revalidatePath(`/scenarios/${scenarioId}`);
  revalidatePath('/home');
  return ok(undefined);
};

/**
 * 操作時点の認証情報でプレイ済み状態を切り替える。
 */
export const togglePlayedForCurrentUserAction = async (
  scenarioId: string,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  const result = await togglePlayed(scenarioId, viewer.data);
  if (!result.success) {
    logger.error`プレイ済みを保存できませんでした: ${result.error}`;
    return err({ message: PLAYED_ERROR_MESSAGE });
  }

  revalidatePath(`/scenarios/${scenarioId}`);
  return ok(undefined);
};
