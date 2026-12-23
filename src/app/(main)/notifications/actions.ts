'use server';

import { markAllNotificationsRead, markNotificationRead } from './adapter';
import { READ_ERROR_MESSAGE } from './messages';
import { notificationCategorySchema, notificationIdSchema } from './schema';

import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

const logger = getAppLogger(['app', 'notifications']);

/** 本人あての通知を1件既読にする。他人の通知や存在しない ID は err。 */
export const markNotificationReadAction = async (
  notificationId: string,
): Promise<Result<void, SaveFailure>> => {
  const parsed = notificationIdSchema.safeParse(notificationId);
  if (!parsed.success) return err({ message: '無効な通知IDです' });
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  const result = await markNotificationRead(viewer.data, parsed.data);
  // 他人の通知・存在しない ID という想定内の拒否も含むので warn にする。
  // まとめての既読は0行でも成功するので、失敗は DB の異常だけで error にしている
  if (!result.success) {
    logger.warn`通知を既読にできませんでした: ${result.error}`;
    return err({ message: READ_ERROR_MESSAGE });
  }
  return result;
};

/** 本人あての未読をまとめて既読にする。category を指定すると、その種類だけ。 */
export const markAllNotificationsReadAction = async (input: {
  category: string;
}): Promise<Result<void, SaveFailure>> => {
  const parsed = notificationCategorySchema.safeParse(input.category);
  if (!parsed.success) return err({ message: '無効な通知の種類です' });
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);
  const result = await markAllNotificationsRead(viewer.data, parsed.data);
  if (!result.success) {
    logger.error`通知をまとめて既読にできませんでした: ${result.error}`;
    return err({ message: READ_ERROR_MESSAGE });
  }
  return result;
};
