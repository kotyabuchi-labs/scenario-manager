import { isNil } from 'ramda';

import { NotificationTypes } from '@/db/enum';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { Result } from '@/types/result';
import type { NotificationCategory } from './searchParams';

// 表示で文言と移る先を組み立てるのに要る対象を埋め込む（text-built-on-display）。
// left_session_name は、参加していない人に届く通知のセッションの名前（招待・GM の交代・申請の一括拒否・参加者から外された通知だけ）。
// left_session_link_id は、そのセッションが URL を知っている人だけのときの ID。読めなくても、URL を開けば見られる。
// users を指す外部キーが2本（受け手・操作した人）あるので、操作した人は外部キーを名指しする。
const NOTIFICATION_SELECT = `
  notification_id, type, is_read, created_at, feedback_status, organizer_message,
  left_session_name, left_session_link_id,
  actor:users!notifications_actor_id_fkey(user_id, nickname, image),
  session:game_sessions(
    game_session_id, session_name, schedule_phase,
    schedule_blocks:game_schedule_time_blocks(start_at, end_at),
    scenario:scenarios(scenario_id, name)
  ),
  feedback:feedbacks(feedback_id, title),
  comment:feedback_comments(comment_id, content)
`;

/**
 * 本人あての通知を新しい順に読む。limit を渡さなければ全件（半年を過ぎた通知は毎日消える）。
 * 作成日時が同じ通知は ID で並べ、毎回同じ順にする。
 * 行の型（interface.ts の NotificationItem）は、この戻り値から導く。
 */
export const listNotifications = async (userId: string, limit?: number) => {
  const supabase = await createDbClient();
  let query = supabase
    .from('notifications')
    .select(NOTIFICATION_SELECT)
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .order('notification_id');
  if (!isNil(limit)) query = query.limit(limit);
  const { data, error } = await query;
  if (!isNil(error) || isNil(data))
    return err(new Error(error?.message ?? '通知を取得できませんでした'));
  return ok(data);
};

/** 本人あての1件。本人の行が無ければ（他人の通知・存在しない ID）null。 */
export const findNotification = async (
  userId: string,
  notificationId: string,
) => {
  const supabase = await createDbClient();
  const { data, error } = await supabase
    .from('notifications')
    .select(NOTIFICATION_SELECT)
    .eq('recipient_id', userId)
    .eq('notification_id', notificationId)
    .maybeSingle();
  if (!isNil(error)) return err(new Error(error.message));
  return ok(data);
};

/** 本人あての未読の件数。 */
export const countUnread = async (userId: string): Promise<Result<number>> => {
  const supabase = await createDbClient();
  const { count, error } = await supabase
    .from('notifications')
    .select('notification_id', { count: 'exact' })
    .limit(0)
    .eq('recipient_id', userId)
    .eq('is_read', false);
  if (!isNil(error) || isNil(count))
    return err(new Error(error?.message ?? '未読の件数を取得できませんでした'));
  return ok(count);
};

/** 本人あての1件を既読にする。本人の行が無ければ（他人の通知・存在しない ID）err。 */
export const markNotificationRead = async (
  userId: string,
  notificationId: string,
): Promise<Result<void>> => {
  const supabase = await createDbClient();
  const { data, error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('recipient_id', userId)
    .eq('notification_id', notificationId)
    .select('notification_id');
  if (!isNil(error)) return err(new Error(error.message));
  if (isNil(data) || data.length === 0)
    return err(new Error('既読にする通知が見つかりませんでした'));
  return ok(undefined);
};

const NOTIFICATION_TYPE_LIST = Object.values(NotificationTypes);

/** 種類（category）ごとの通知の型の一覧。all はすべての型。 */
const TYPES_BY_CATEGORY = {
  all: NOTIFICATION_TYPE_LIST.map(({ value }) => value),
  session: NOTIFICATION_TYPE_LIST.filter(
    ({ category }) => category === 'session',
  ).map(({ value }) => value),
  feedback: NOTIFICATION_TYPE_LIST.filter(
    ({ category }) => category === 'feedback',
  ).map(({ value }) => value),
} satisfies Record<NotificationCategory, string[]>;

/**
 * 本人あての未読をまとめて既読にする。category が all でなければ、その種類だけ。
 * 分岐でクエリを組み替えず、all もすべての型の一覧で絞る（台帳の抽出が呼び出しを辿れる形にする）。
 * 0行でも成功（別のタブで先に既読にしていた場合に、表示を戻さない）。
 */
export const markAllNotificationsRead = async (
  userId: string,
  category: NotificationCategory,
): Promise<Result<void>> => {
  const supabase = await createDbClient();
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('recipient_id', userId)
    .eq('is_read', false)
    .in('type', TYPES_BY_CATEGORY[category]);
  if (!isNil(error)) return err(new Error(error.message));
  return ok(undefined);
};
