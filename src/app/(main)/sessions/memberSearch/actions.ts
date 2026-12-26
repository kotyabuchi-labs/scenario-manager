'use server';

import { MIN_QUERY_LENGTH } from './constants';
import { MEMBER_SEARCH_FAILED, MEMBER_SEARCH_FAILED_MESSAGE } from './messages';

import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { saveFailureMessage } from '@/lib/saveFailureMessage';
import { containsFilter, quoteFilterValue } from '@/lib/supabase/filterValue';
import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { Tables } from '@/db/types';
import type { ActionFailure } from '@/lib/actionFailure';

const logger = getAppLogger(['app', 'sessions']);

/** ユーザー検索結果の型 */
export type UserSummary = Pick<
  Tables<'users'>,
  'user_id' | 'user_name' | 'nickname' | 'image'
>;

/**
 * ユーザーを名前で検索するServer Action
 *
 * セキュリティ:
 * - 認証必須
 * - 2文字未満のクエリは空配列を即座に返す（ユーザー列挙攻撃の防止）
 * - 上限10件
 */
export const searchUsersAction = async (
  query: string,
): Promise<Result<UserSummary[], ActionFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) {
    return err({
      message: saveFailureMessage(MEMBER_SEARCH_FAILED, viewer.error),
    });
  }

  if (query.length < MIN_QUERY_LENGTH) {
    return ok([]);
  }

  const supabase = await createClient();
  const { operator, pattern } = containsFilter(query);
  const filter = `${operator}.${quoteFilterValue(pattern)}`;

  const { data, error } = await supabase
    .from('users')
    .select('user_id, user_name, nickname, image')
    .or(`user_name.${filter},nickname.${filter}`)
    .limit(10);

  if (error) {
    logger.error`利用者を検索できませんでした: ${error}`;
    return err({ message: MEMBER_SEARCH_FAILED_MESSAGE });
  }

  return ok(data);
};
