import { isNil } from 'ramda';

import { createBotDbClient } from '../db';
import { toResult, toVoidResult } from '../dbResult';

import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { DiscordBotEnv } from '../env';
import type { PushReminder } from './reminderMessage';

type ClaimedRow =
  Database['public']['Functions']['claim_push_delivery']['Returns'][number];
/** 取り出した予定。生成された型は null を表せないので、片方だけが入る2つを直す */
type PushDelivery = Omit<ClaimedRow, 'notification_id' | 'payload'> & {
  notification_id: ClaimedRow['notification_id'] | null;
  payload: ClaimedRow['payload'] | null;
};

// 通知の画面（notifications/adapter.ts）と同じ文を作るのに要る列。
// left_session_name は利用者としてログインしていないと読めないので、セッションの名前を直接読む
const NOTIFICATION_COLUMNS = `
  notification_id, type, created_at, feedback_status, organizer_message,
  actor:users!notifications_actor_id_fkey(nickname),
  session:game_sessions(
    session_name, schedule_phase,
    schedule_blocks:game_schedule_time_blocks(start_at, end_at),
    scenario:scenarios(name)
  ),
  feedback:feedbacks(title),
  comment:feedback_comments(content)
`;

/** 最初の1行。無ければ null */
const firstOf = <T>(result: Result<T[]>): Result<T | null> =>
  result.success ? ok(result.data[0] ?? null) : result;

/** リマインダーを、受け取る人のブラウザごとの送る予定に足す。同じ event_key は1人に1回しか足さない */
export const enqueueReminders = (
  env: DiscordBotEnv,
  reminders: PushReminder[],
) =>
  toVoidResult(
    createBotDbClient(env).rpc('enqueue_push_reminders', {
      p_reminders: reminders,
    }),
  );

/** いま送れる予定の数 */
export const countPendingDeliveries = async (
  env: DiscordBotEnv,
): Promise<Result<number>> => {
  try {
    const { data, error } = await createBotDbClient(env).rpc(
      'count_pending_push_deliveries',
    );
    return isNil(error) && !isNil(data)
      ? ok(data)
      : err(new Error(error?.message ?? '件数が返りませんでした'));
  } catch (e) {
    return err(e instanceof Error ? e : new Error('DB 呼び出しで例外'));
  }
};

/** 送る予定を1件取り出し、ほかの処理が取り出さないよう印を付ける。無ければ null */
export const claimDelivery = async (
  env: DiscordBotEnv,
): Promise<Result<PushDelivery | null>> =>
  firstOf(
    await toResult<PushDelivery>(
      createBotDbClient(env).rpc('claim_push_delivery'),
    ),
  );

/** 文を組み立てるのに要る通知の中身 */
export const fetchNotification = async (
  env: DiscordBotEnv,
  notificationId: string,
) =>
  firstOf(
    await toResult(
      createBotDbClient(env)
        .from('notifications')
        .select(NOTIFICATION_COLUMNS)
        .eq('notification_id', notificationId)
        .limit(1),
    ),
  );

/** 届いていないと確かめられた予定を、availableAt からもう一度送れるようにする */
export const releaseDelivery = (
  env: DiscordBotEnv,
  deliveryId: string,
  availableAt: Date,
) =>
  toVoidResult(
    createBotDbClient(env)
      .from('push_deliveries')
      .update({ claimed_at: null, available_at: availableAt.toISOString() })
      .eq('delivery_id', deliveryId),
  );

/** 無効になった届け先を消す */
export const removeSubscription = (
  env: DiscordBotEnv,
  subscriptionId: string,
) =>
  toVoidResult(
    createBotDbClient(env)
      .from('push_subscriptions')
      .delete()
      .eq('subscription_id', subscriptionId),
  );

export type { PushDelivery };
