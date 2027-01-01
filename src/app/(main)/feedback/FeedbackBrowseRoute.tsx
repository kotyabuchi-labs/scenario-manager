import { FeedbackBrowse } from './_components/FeedbackBrowse';
import { FeedbackBrowseLoginRequired } from './_components/FeedbackBrowseLoginRequired';
import { getFeedbackCounts } from './adapter';
import { getFeedbackViewer } from './getFeedbackViewer';

import { getAppLogger } from '@/lib/logger';

export const FeedbackBrowseRoute = async () => {
  const viewer = await getFeedbackViewer();
  if (!viewer.success && viewer.error.reason === 'unauthenticated') {
    return <FeedbackBrowseLoginRequired />;
  }

  // 利用者を確認できなくても一覧の枠は出す。失敗と再試行は、投稿の取得が受け持つ
  const counts = await getFeedbackCounts();
  if (!counts.success) {
    getAppLogger(['app', 'feedback'])
      .error`フィードバックの件数を取得できませんでした: ${counts.error}`;
  }

  return (
    <FeedbackBrowse
      viewerId={viewer.success ? viewer.data.userId : null}
      isModerator={viewer.success && viewer.data.isModerator}
      counts={counts.success ? counts.data : null}
    />
  );
};
