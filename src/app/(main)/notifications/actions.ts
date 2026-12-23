'use server';

import { isNil } from 'ramda';

import { markAllNotificationsRead, markNotificationRead } from './adapter';
import { notificationCategorySchema, notificationIdSchema } from './schema';

import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'notifications']);

/** 本人あての通知を1件既読にする。他人の通知や存在しない ID は err。 */
export const markNotificationReadAction = async (
  notificationId: string,
): Promise<Result<void>> => {
  const parsed = notificationIdSchema.safeParse(notificationId);
  if (!parsed.success) return err(new Error('無効な通知IDです'));
  const userId = await getCurrentUserId();
  if (isNil(userId)) return err(new Error('ログインが必要です'));
  const result = await markNotificationRead(userId, parsed.data);
  // 他人の通知・存在しない ID という想定内の拒否も含むので warn にする。
  // まとめての既読は0行でも成功するので、失敗は DB の異常だけで error にしている
  if (!result.success)
    logger.warn`通知を既読にできませんでした: ${result.error}`;
  return result;
};

/** 本人あての未読をまとめて既読にする。category を指定すると、その種類だけ。 */
export const markAllNotificationsReadAction = async (input: {
  category: string;
}): Promise<Result<void>> => {
  const parsed = notificationCategorySchema.safeParse(input.category);
  if (!parsed.success) return err(new Error('無効な通知の種類です'));
  const userId = await getCurrentUserId();
  if (isNil(userId)) return err(new Error('ログインが必要です'));
  const result = await markAllNotificationsRead(userId, parsed.data);
  if (!result.success)
    logger.error`通知をまとめて既読にできませんでした: ${result.error}`;
  return result;
};
