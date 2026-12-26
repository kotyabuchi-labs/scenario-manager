import { isNil, uniq } from 'ramda';

import type { Database } from '@/db/types';

/** セッションの主催者（GM と作成者）。同じ人なら1人、GM が未定なら作成者だけ */
export const managerIdsOf = ({
  keeper_id,
  created_by_id,
}: Pick<
  Database['public']['Tables']['game_sessions']['Row'],
  'keeper_id' | 'created_by_id'
>): string[] =>
  isNil(keeper_id) ? [created_by_id] : uniq([keeper_id, created_by_id]);
