import { createBotDbClient } from '../db';
import {
  MAX_DETAIL_ROWS,
  toCompleteResult,
  toResult,
  toVoidResult,
} from '../dbResult';

import { ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';
import type {
  AvailabilityRow,
  GuildRow,
  ParticipantRow,
  ScenarioRow,
  ScheduleBlockRow,
  SessionRow,
  UserRow,
} from './types';

/** 1回の Cron で扱う上限（サブリクエスト上限と実行時間を守るため） */
const MAX_ROWS = 100;
/** 通知先チャンネルを設定済みのサーバー */
export const fetchNotifyGuilds = (env: DiscordBotEnv) =>
  toResult<GuildRow>(
    createBotDbClient(env)
      .from('discord_guilds')
      .select('guild_id, notify_channel_id, created_at')
      .not('notify_channel_id', 'is', null)
      .limit(MAX_ROWS),
  );

/** 指定日時以降に登録されたシナリオ */
export const fetchRecentScenarios = (env: DiscordBotEnv, since: Date) =>
  toResult<ScenarioRow>(
    createBotDbClient(env)
      .from('scenarios')
      .select('scenario_id, name, author, description, created_at')
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: true })
      .limit(MAX_ROWS),
  );

/** 期間内に開始する確定日程 */
export const fetchUpcomingScheduleBlocks = (
  env: DiscordBotEnv,
  from: Date,
  until: Date,
) =>
  toResult<ScheduleBlockRow>(
    createBotDbClient(env)
      .from('game_schedule_time_blocks')
      .select('game_schedule_time_block_id, session_id, start_at, end_at')
      .gt('start_at', from.toISOString())
      .lte('start_at', until.toISOString())
      .order('start_at', { ascending: true })
      .limit(MAX_ROWS),
  );

const SESSION_COLUMNS =
  'game_session_id, session_name, session_phase, schedule_phase, manager_ids, rescheduled_at, scenario:scenarios(name), keeper:users!game_sessions_keeper_id_users_user_id_fk(nickname)';

/** ID 指定でセッションを取得 */
export const fetchSessionsByIds = (env: DiscordBotEnv, ids: string[]) =>
  toResult<SessionRow>(
    createBotDbClient(env)
      .from('game_sessions')
      .select(SESSION_COLUMNS)
      .in('game_session_id', ids)
      .limit(MAX_ROWS),
  );

/** 日程調整中で進行前のセッション */
export const fetchAdjustingSessions = (env: DiscordBotEnv) =>
  toResult<SessionRow>(
    createBotDbClient(env)
      .from('game_sessions')
      .select(SESSION_COLUMNS)
      .eq('schedule_phase', 'ADJUSTING')
      .in('session_phase', ['RECRUITING', 'PREPARATION'])
      .limit(MAX_ROWS),
  );

/** セッションの確定済み参加者 */
export const fetchConfirmedParticipants = (
  env: DiscordBotEnv,
  sessionIds: string[],
) =>
  toCompleteResult<ParticipantRow>(
    createBotDbClient(env)
      .from('session_participants')
      .select('session_id, user_id, participant_status, participant_type')
      .in('session_id', sessionIds)
      .eq('participant_status', 'CONFIRMED')
      .limit(MAX_DETAIL_ROWS),
  );

/** スケジュール（空き時間）の提出状況 */
export const fetchAvailabilities = (env: DiscordBotEnv, sessionIds: string[]) =>
  toCompleteResult<AvailabilityRow>(
    createBotDbClient(env)
      .from('session_availability_time_blocks')
      .select('session_id, user_id, end_at')
      .in('session_id', sessionIds)
      .limit(MAX_DETAIL_ROWS),
  );

/** ユーザーの Discord ID と DM 通知の同意、DM で受け取らないと決めた種類 */
export const fetchUsersByIds = (env: DiscordBotEnv, userIds: string[]) =>
  toCompleteResult<UserRow>(
    createBotDbClient(env)
      .from('users')
      .select(
        'user_id, discord_account_id, discord_dm_enabled, notification_opt_outs(kind)',
      )
      .in('user_id', userIds)
      .eq('notification_opt_outs.channel', 'DISCORD_DM')
      .limit(MAX_DETAIL_ROWS),
  );

/** 送信済み（または送信を諦めた）通知キー */
export const fetchSentKeys = async (
  env: DiscordBotEnv,
  keys: string[],
): Promise<Result<Set<string>>> => {
  const result = await toResult<{ notification_key: string }>(
    createBotDbClient(env)
      .from('discord_notification_log')
      .select('notification_key')
      .in('notification_key', keys),
  );
  if (!result.success) return result;
  return ok(new Set(result.data.map((row) => row.notification_key)));
};

/**
 * 送る前に、これから送る通知として記録し、記録できたキーを返す。
 * 送ったあとの記録に失敗しても、このキーが残るので二度送らない。
 * ほかの実行が先に記録したキーは返さない
 */
export const claimNotifications = async (
  env: DiscordBotEnv,
  keys: string[],
): Promise<Result<Set<string>>> => {
  const result = await toResult<{ notification_key: string }>(
    createBotDbClient(env)
      .from('discord_notification_log')
      .upsert(
        keys.map((key) => ({ notification_key: key, is_delivered: false })),
        { onConflict: 'notification_key', ignoreDuplicates: true },
      )
      .select('notification_key'),
  );
  if (!result.success) return result;
  return ok(new Set(result.data.map((row) => row.notification_key)));
};

/** 届いた通知として記録する */
export const recordDelivered = (env: DiscordBotEnv, keys: string[]) =>
  toVoidResult(
    createBotDbClient(env)
      .from('discord_notification_log')
      .update({ is_delivered: true })
      .in('notification_key', keys),
  );

/** 送らなかった通知の記録を消し、次回に送れるようにする */
export const releaseNotifications = (env: DiscordBotEnv, keys: string[]) =>
  toVoidResult(
    createBotDbClient(env)
      .from('discord_notification_log')
      .delete()
      .in('notification_key', keys),
  );
