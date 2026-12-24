import { isNil } from 'ramda';

import { listNotifications } from './adapter';

import { getAppLogger } from '@/lib/logger';
import { getPageViewerId } from '@/lib/pageViewerId';

const logger = getAppLogger(['app', 'notifications']);

/**
 * 通知の画面に出す、保存されているすべての通知（list-all-show-in-pages）。
 * 半年たった通知は毎日の削除で消えるので、期間では絞らない。未ログインなら null。
 * 利用者を確認できない・読み出しに失敗したら投げて、error.tsx の再試行の画面を出す。
 */
export const getNotificationsViewModel = async () => {
  const userId = await getPageViewerId();
  if (isNil(userId)) return null;

  const result = await listNotifications(userId);
  if (!result.success) {
    logger.error`通知の一覧を読めませんでした: ${result.error}`;
    throw result.error;
  }
  return { notifications: result.data };
};
