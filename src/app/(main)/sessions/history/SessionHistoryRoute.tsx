import { isNil } from 'ramda';

import { LoginPrompt } from '../_components/LoginPrompt';
import { HistoryBrowse } from './_components/HistoryBrowse';

import { getPageViewerId } from '@/lib/pageViewerId';

export const SessionHistoryRoute = async () => {
  const userId = await getPageViewerId();

  if (isNil(userId)) {
    return <LoginPrompt message="参加履歴を確認するにはログインが必要です" />;
  }

  return <HistoryBrowse viewerId={userId} />;
};
