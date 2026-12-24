import { isNil } from 'ramda';

import { FeedbackBrowse } from './_components/FeedbackBrowse';
import { FeedbackBrowseLoginRequired } from './_components/FeedbackBrowseLoginRequired';
import { getFeedbackCounts } from './adapter';
import { getFeedbackAuth } from './getFeedbackAuth';

import { selectCurrentUser } from '@/db/helpers';
import { getAppLogger } from '@/lib/logger';

export const FeedbackBrowseRoute = async () => {
  const { supabase, user } = await getFeedbackAuth();
  if (isNil(user)) return <FeedbackBrowseLoginRequired />;

  const [{ data: dbUser }, counts] = await Promise.all([
    selectCurrentUser(supabase).select('user_id').maybeSingle(),
    getFeedbackCounts(),
  ]);

  if (!counts.success) {
    getAppLogger(['app', 'feedback'])
      .error`フィードバックの件数を取得できませんでした: ${counts.error}`;
  }

  return (
    <FeedbackBrowse
      viewerId={dbUser?.user_id ?? null}
      counts={counts.success ? counts.data : null}
    />
  );
};
