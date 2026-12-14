import { isNil } from 'ramda';

import { LoginPrompt } from '../_components/LoginPrompt';
import { SessionsBrowse } from '../_components/SessionsBrowse';
import { getCurrentUserId } from '../adapter';

import { getTokyoDate } from '@/lib/sessionSchedule';

export const SessionsBrowseRoute = async () => {
  const userId = await getCurrentUserId();

  return isNil(userId) ? (
    <LoginPrompt message="参加予定を確認するにはログインが必要です" />
  ) : (
    <SessionsBrowse viewerId={userId} today={getTokyoDate()} />
  );
};
