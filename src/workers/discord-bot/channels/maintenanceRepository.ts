import { createBotDbClient } from '../db';
import {
  MAX_DETAIL_ROWS,
  toCompleteResult,
  toResult,
  toVoidResult,
} from '../dbResult';

import { parseTimestamp } from '@/lib/dateTime';
import { ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';
import type {
  ChannelRecordRow,
  ChannelSessionRow,
  MemberSets,
  SessionParticipantRow,
  StoredChannel,
} from './types';

const RECORD_COLUMNS =
  'session_id, guild_id, category_id, category_name, channels, synced_members, delete_after, created_at';

/** 作成済みの記録（同期が古い順。一度も同期していないものを先に） */
export const fetchReadyRecords = (env: DiscordBotEnv, limit: number) =>
  toResult<ChannelRecordRow>(
    createBotDbClient(env)
      .from('session_discord_channels')
      .select(RECORD_COLUMNS)
      .eq('is_ready', true)
      .order('last_synced_at', { ascending: true, nullsFirst: true })
      .limit(limit),
  );

/** 作成中のまま古くなった記録（作成処理が途中で打ち切られたもの） */
export const fetchStaleCreations = (
  env: DiscordBotEnv,
  staleBefore: Date,
  limit: number,
) =>
  toResult<ChannelRecordRow>(
    createBotDbClient(env)
      .from('session_discord_channels')
      .select(RECORD_COLUMNS)
      .eq('is_ready', false)
      .lte('created_at', staleBefore.toISOString())
      .order('created_at', { ascending: true })
      .limit(limit),
  );

/** 複数セッションの情報 */
export const fetchChannelSessions = (
  env: DiscordBotEnv,
  sessionIds: string[],
) =>
  toCompleteResult<ChannelSessionRow>(
    createBotDbClient(env)
      .from('game_sessions')
      .select(
        'game_session_id, session_name, session_phase, schedule_phase, manager_ids, recruited_player_count, max_participant_count',
      )
      .in('game_session_id', sessionIds)
      .limit(MAX_DETAIL_ROWS),
  );

/** 複数セッションの確定済み参加者（参加確定順） */
export const fetchConfirmedMembersOf = (
  env: DiscordBotEnv,
  sessionIds: string[],
) =>
  toCompleteResult<SessionParticipantRow>(
    createBotDbClient(env)
      .from('session_participants')
      .select('session_id, user_id, participant_type, approved_at, created_at')
      .in('session_id', sessionIds)
      .eq('participant_status', 'CONFIRMED')
      .order('approved_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .limit(MAX_DETAIL_ROWS),
  );

/** 複数セッションの確定日程の開始日時（セッション ID ごと） */
export const fetchScheduleStartsOf = async (
  env: DiscordBotEnv,
  sessionIds: string[],
): Promise<Result<Map<string, Date[]>>> => {
  const blocks = await toCompleteResult<{
    session_id: string;
    start_at: string;
  }>(
    createBotDbClient(env)
      .from('game_schedule_time_blocks')
      .select('session_id, start_at')
      .in('session_id', sessionIds)
      .order('start_at', { ascending: true })
      .limit(MAX_DETAIL_ROWS),
  );
  if (!blocks.success) return blocks;
  const starts = new Map<string, Date[]>();
  for (const block of blocks.data) {
    starts.set(block.session_id, [
      ...(starts.get(block.session_id) ?? []),
      parseTimestamp(block.start_at),
    ]);
  }
  return ok(starts);
};

/** 同期・削除予定の結果を保存する */
type RecordPatch = {
  channels?: StoredChannel[];
  syncedMembers?: MemberSets;
  categoryName?: string;
  deleteAfter?: Date | null;
};

/** 作成済みの記録を更新する（同期時刻も進める）。undefined の項目は変えず、deleteAfter の null は予定の取り消し */
export const updateRecord = (
  env: DiscordBotEnv,
  sessionId: string,
  patch: RecordPatch,
  now: Date,
) =>
  toVoidResult(
    createBotDbClient(env)
      .from('session_discord_channels')
      .update({
        ...(patch.channels === undefined ? {} : { channels: patch.channels }),
        ...(patch.syncedMembers === undefined
          ? {}
          : { synced_members: patch.syncedMembers }),
        ...(patch.categoryName === undefined
          ? {}
          : { category_name: patch.categoryName }),
        ...(patch.deleteAfter === undefined
          ? {}
          : { delete_after: patch.deleteAfter?.toISOString() ?? null }),
        last_synced_at: now.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq('session_id', sessionId)
      .eq('is_ready', true),
  );

/** 変更の無かった記録の同期時刻をまとめて進める（次回は後回しになる） */
export const touchRecords = (
  env: DiscordBotEnv,
  sessionIds: string[],
  now: Date,
) =>
  toVoidResult(
    createBotDbClient(env)
      .from('session_discord_channels')
      .update({ last_synced_at: now.toISOString() })
      .in('session_id', sessionIds)
      .eq('is_ready', true),
  );

/** チャンネルを削除し終えた記録を消す */
export const deleteReadyRecord = (env: DiscordBotEnv, sessionId: string) =>
  toVoidResult(
    createBotDbClient(env)
      .from('session_discord_channels')
      .delete()
      .eq('session_id', sessionId)
      .eq('is_ready', true),
  );

/** 片付けた作成途中の記録を消す。その間に取り直された記録は消さない */
export const deleteStaleCreation = (
  env: DiscordBotEnv,
  sessionId: string,
  staleBefore: Date,
) =>
  toVoidResult(
    createBotDbClient(env)
      .from('session_discord_channels')
      .delete()
      .eq('session_id', sessionId)
      .eq('is_ready', false)
      .lte('created_at', staleBefore.toISOString()),
  );

export type { RecordPatch };
