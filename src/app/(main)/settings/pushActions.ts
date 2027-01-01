'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import {
  PUSH_DISABLE_FAILED_MESSAGE,
  PUSH_ENABLE_FAILED_MESSAGE,
  type PushKindInput,
  type PushSubscriptionInput,
  pushKindSchema,
  pushSubscriptionSchema,
} from './_components/pushSchema';
import { NOTIFICATION_SAVE_FAILED_MESSAGE } from './_components/schema';
import { saveNotificationKind } from './adapter';
import { deletePushSubscription, savePushSubscription } from './pushAdapter';

import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import {
  forgetPushSubscriptionId,
  readPushSubscriptionId,
  rememberPushSubscriptionId,
} from '@/lib/webPush/subscriptionCookie';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

const logger = getAppLogger(['app', 'settings']);

/** 使っているブラウザを、ログイン中の本人のプッシュ通知の届け先にする。 */
export const enablePush = async (
  input: PushSubscriptionInput,
): Promise<Result<void, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const parsed = pushSubscriptionSchema.safeParse(input);
  if (!parsed.success) return err({ message: PUSH_ENABLE_FAILED_MESSAGE });

  const previousId = await readPushSubscriptionId();
  const saved = await savePushSubscription(parsed.data);
  if (!saved.success) {
    logger.error`プッシュ通知の届け先を保存できませんでした: ${saved.error}`;
    return err({ message: PUSH_ENABLE_FAILED_MESSAGE });
  }
  await rememberPushSubscriptionId(saved.data);

  // このブラウザの前の届け先は、もう受け取れない。消せなくても、次に送ろうとしたときに消える
  if (!isNil(previousId) && previousId !== saved.data) {
    const removed = await deletePushSubscription(previousId);
    if (!removed.success)
      logger.warn`プッシュ通知の前の届け先を消せませんでした: ${removed.error}`;
  }

  revalidatePath('/settings');
  return ok(undefined);
};

/** 使っているブラウザを、ログイン中の本人のプッシュ通知の届け先から外す。 */
export const disablePush = async (): Promise<Result<void, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const subscriptionId = await readPushSubscriptionId();
  if (!isNil(subscriptionId)) {
    const removed = await deletePushSubscription(subscriptionId);
    if (!removed.success) {
      logger.error`プッシュ通知の届け先を消せませんでした: ${removed.error}`;
      return err({ message: PUSH_DISABLE_FAILED_MESSAGE });
    }
    await forgetPushSubscriptionId();
  }

  revalidatePath('/settings');
  return ok(undefined);
};

/** プッシュ通知の1つの種類を受け取るかを、ログイン中の本人の設定として保存する。 */
export const updatePushKind = async (
  input: PushKindInput,
): Promise<Result<void, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const parsed = pushKindSchema.safeParse(input);
  if (!parsed.success)
    return err({ message: NOTIFICATION_SAVE_FAILED_MESSAGE });

  const saved = await saveNotificationKind(user.data, 'WEB_PUSH', parsed.data);
  if (!saved.success) {
    logger.error`プッシュ通知の種類の設定を保存できませんでした: ${saved.error}`;
    return err({ message: NOTIFICATION_SAVE_FAILED_MESSAGE });
  }

  revalidatePath('/settings');
  return ok(undefined);
};
