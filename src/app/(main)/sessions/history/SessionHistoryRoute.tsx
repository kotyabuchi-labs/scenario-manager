import { isNil } from 'ramda';

import { LoginPrompt } from '../_components/LoginPrompt';
import { getCurrentUserId } from '../adapter';
import { HistoryBrowse } from './_components/HistoryBrowse';

export const SessionHistoryRoute = async () => {
  const userId = await getCurrentUserId();

  if (isNil(userId)) {
    return <LoginPrompt message="参加履歴を確認するにはログインが必要です" />;
  }

  return <HistoryBrowse viewerId={userId} />;
};
