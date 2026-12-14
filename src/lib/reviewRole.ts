import { isNil } from 'ramda';

import type { Database } from '@/db/types';

type Tables = Database['public']['Tables'];
type ReviewRole = 'GM' | 'PL' | null;

/** レビューに関連するセッションでの投稿者の役割を返す。 */
export const getReviewRole = (
  userId: Tables['user_reviews']['Row']['user_id'],
  session: Pick<Tables['game_sessions']['Row'], 'keeper_id'> | null,
): ReviewRole => {
  if (isNil(session)) return null;
  return session.keeper_id === userId ? 'GM' : 'PL';
};

export type { ReviewRole };
