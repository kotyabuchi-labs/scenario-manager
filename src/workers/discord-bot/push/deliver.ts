import { isNil } from 'ramda';

import { MINUTE_MS } from '../notifications/constants';
import { buildNotificationMessage } from './message';
import {
  claimDelivery,
  fetchNotification,
  releaseDelivery,
  removeSubscription,
} from './repository';
import { sendPush } from './send';

import { fromEpochMs } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';

import type { DiscordBotEnv } from '../env';
import type { PushDelivery } from './repository';

const logger = getAppLogger(['app', 'discord-bot']);

/** まだ送っていない予定を、retryAt から送り直せるように戻す */
const release = async (
  env: DiscordBotEnv,
  { delivery_id: id }: PushDelivery,
  retryAt: Date,
): Promise<void> => {
  const released = await releaseDelivery(env, id, retryAt);
  if (!released.success) {
    logger.error`送れなかったプッシュ通知を戻せませんでした（送り直さない）: ${id} ${released.error}`;
  }
};

/**
 * 送る予定を1件取り出して送る。二重に送らないよう、取り出した時点で送ったことにし、
 * 届いていないと確かめられたときだけ戻す
 */
export const deliverNextPush = async (
  env: DiscordBotEnv,
  now: Date = new Date(),
): Promise<void> => {
  const claimed = await claimDelivery(env);
  if (!claimed.success) {
    logger.error`送るプッシュ通知の取り出しに失敗: ${claimed.error}`;
    return;
  }
  const delivery = claimed.data;
  if (isNil(delivery) || isNil(delivery.notification_id)) return;
  const { delivery_id: id } = delivery;

  const notification = await fetchNotification(env, delivery.notification_id);
  if (!notification.success) {
    logger.warn`プッシュ通知の中身の取得に失敗（送り直す）: ${id} ${notification.error}`;
    await release(env, delivery, fromEpochMs(now.getTime() + MINUTE_MS));
    return;
  }
  const message = isNil(notification.data)
    ? null
    : buildNotificationMessage(notification.data);
  if (isNil(message)) {
    logger.warn`プッシュ通知の文を組み立てられませんでした（送らない）: ${id}`;
    return;
  }

  const outcome = await sendPush(env, delivery, message, now);
  switch (outcome.status) {
    case 'sent':
      return;
    case 'gone': {
      const removed = await removeSubscription(env, delivery.subscription_id);
      if (!removed.success) {
        logger.error`無効になった届け先を消せませんでした（次に送るときに消す）: ${id} ${removed.error}`;
      }
      return;
    }
    case 'retry':
      logger.warn`プッシュ通知の送信に一時失敗（送り直す）: ${id}`;
      await release(env, delivery, outcome.retryAt);
      return;
    case 'unencrypted':
      logger.error`プッシュ通知を暗号化できませんでした。VAPID_PRIVATE_KEY を確かめてください（送り直す）: ${id} ${outcome.reason}`;
      await release(env, delivery, outcome.retryAt);
      return;
    case 'rejected':
      logger.error`プッシュ通知を断られました（送り直さない）: ${id} ${outcome.code}`;
      return;
    default: {
      const unhandled: never = outcome;
      return unhandled;
    }
  }
};
