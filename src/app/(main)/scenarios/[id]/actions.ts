'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import { setFavorite, togglePlayed } from './adapter';

import { getCurrentUser } from '@/db/currentUser';
import { createClient } from '@/lib/supabase/server';

const getCurrentUserId = async (): Promise<string> => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (isNil(authUser)) throw new Error('ログインが必要です');

  const userResult = await getCurrentUser();
  if (!userResult.success || isNil(userResult.data)) {
    throw new Error('ユーザー情報を取得できませんでした');
  }

  return userResult.data.userId;
};

/**
 * 操作時点の認証情報で、指定されたお気に入り状態を保存する。
 */
export const setFavoriteForCurrentUserAction = async (
  scenarioId: string,
  isFavorite: boolean,
): Promise<void> => {
  const userId = await getCurrentUserId();
  const result = await setFavorite(scenarioId, userId, isFavorite);
  if (!result.success) throw result.error;

  revalidatePath(`/scenarios/${scenarioId}`);
  revalidatePath('/home');
};

/**
 * 操作時点の認証情報でプレイ済み状態を切り替える。
 */
export const togglePlayedForCurrentUserAction = async (
  scenarioId: string,
): Promise<void> => {
  const userId = await getCurrentUserId();
  const result = await togglePlayed(scenarioId, userId);
  if (!result.success) throw result.error;

  revalidatePath(`/scenarios/${scenarioId}`);
};
