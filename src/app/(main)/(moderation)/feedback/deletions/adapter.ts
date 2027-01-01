import { createDbClient } from '@/lib/supabase/server';
import { camelCaseRows } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { FeedbackDeletion } from './interface';

/** 運営が削除した投稿の記録を、削除の新しい順に読む。DB は運営だけに返す。 */
export const listFeedbackDeletions = async (): Promise<
  Result<FeedbackDeletion[]>
> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('feedback_deletions')
      .select(
        'deletion_id, category, title, description, posted_at, reason, deleted_at, author:users!feedback_deletions_author_id_fkey(nickname), moderator:users!feedback_deletions_deleted_by_fkey(nickname)',
      )
      .order('deleted_at', { ascending: false })
      .order('deletion_id', { ascending: false });
    if (error) return err(new Error(error.message));
    return ok(camelCaseRows(data));
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('削除の記録を取得できませんでした'),
    );
  }
};
