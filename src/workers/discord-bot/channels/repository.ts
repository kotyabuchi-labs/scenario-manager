import { isNil } from 'ramda';

import { createBotDbClient } from '../db';
import {
  MAX_DETAIL_ROWS,
  toCompleteResult,
  toResult,
  toVoidResult,
} from '../dbResult';

import { fromEpochMs, parseTimestamp } from '@/lib/dateTime';
import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { DiscordBotEnv } from '../env';
import type {
  ChannelParticipantRow,
  ChannelSessionRow,
  ChannelState,
  ChannelUserRow,
  SessionChannelsRow,
} from './types';

/** 作成先の候補として、1回に確かめるサーバーの数（1サーバーあたり Discord API 1〜2回） */
const GUILD_PAGE_SIZE = 20;
/** 作成中のまま残った記録を再試行で上書きできるまでの時間 */
const STALE_LOCK_MS = 10 * 60 * 1000;
/** PostgreSQL の一意制約違反・外部キー違反 */
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

/** 1件取得。無ければ null */
const toSingle = async <T>(
  rows: Promise<Result<T[]>>,
): Promise<Result<T | null>> => {
  const result = await rows;
  return result.success ? ok(result.data[0] ?? null) : result;
};

/** アプリのユーザーに紐づく Discord ID（未連携なら null） */
export const fetchUserDiscordId = async (
  env: DiscordBotEnv,
  userId: string,
): Promise<Result<string | null>> => {
  const user = await toSingle(
    toResult<Pick<ChannelUserRow, 'discord_account_id'>>(
      createBotDbClient(env)
        .from('users')
        .select('discord_account_id')
        .eq('user_id', userId)
        .limit(1),
    ),
  );
  return user.success ? ok(user.data?.discord_account_id ?? null) : user;
};

type SetupGuildPage = { guildIds: string[]; nextCursor: string | null };

/** /setup 済みのサーバーの1ページ分（ID 順）。cursor は前のページの最後の ID */
export const fetchSetupGuildIds = async (
  env: DiscordBotEnv,
  cursor: string | null,
): Promise<Result<SetupGuildPage>> => {
  const guilds = await toResult<{ guild_id: string }>(
    createBotDbClient(env)
      .from('discord_guilds')
      .select('guild_id')
      .gt('guild_id', cursor ?? '')
      .order('guild_id')
      // 続きがあるかを見るため、1件多く取る
      .limit(GUILD_PAGE_SIZE + 1),
  );
  if (!guilds.success) return guilds;
  const guildIds = guilds.data.slice(0, GUILD_PAGE_SIZE).map((g) => g.guild_id);
  return ok({
    guildIds,
    nextCursor:
      guilds.data.length > GUILD_PAGE_SIZE ? (guildIds.at(-1) ?? null) : null,
  });
};

/** チャンネルの作成と同期で使うセッションの列 */
export const SESSION_COLUMNS =
  'game_session_id, session_name, session_phase, schedule_phase, manager_ids, created_by_id, max_participant_count, remaining_seat_count';
/** チャンネルの作成と同期で使う参加者の列 */
export const MEMBER_COLUMNS =
  'user_id, participant_type, approved_at, created_at, session_player_slots(slot)';

type Tables = Database['public']['Tables'];
type TemplateRow = Pick<
  Tables['discord_channel_templates']['Row'],
  'name' | 'channels'
>;

type RequesterRow = Pick<ChannelUserRow, 'discord_account_id'> & {
  /** 指定したテンプレート。指定していないか、自分のものでなければ空 */
  discord_channel_templates: TemplateRow[];
};

/**
 * 作成を依頼した人と、その人が作ったテンプレート。
 * 外部への呼び出しを減らすため、1回でまとめて取得する
 */
export const fetchRequester = (
  env: DiscordBotEnv,
  userId: string,
  templateId: string | null,
) =>
  toSingle(
    toResult<RequesterRow>(
      createBotDbClient(env)
        .from('users')
        .select('discord_account_id, discord_channel_templates(name, channels)')
        .eq('user_id', userId)
        // 指定していなければ、どの行にも一致しない値にして空にする
        .eq('discord_channel_templates.template_id', templateId ?? '')
        .limit(1),
    ),
  );

/** 作成するセッションと、確定した日程（日程の調整中なら前回の日程が残ることがある） */
type CreationSessionRow = ChannelSessionRow &
  Pick<Tables['game_sessions']['Row'], 'schedule_date'> & {
    game_schedule_time_blocks: { start_at: string }[];
    /** セッションに選ばれている構成。標準なら null */
    session_channel_templates:
      | (Pick<
          Tables['session_channel_templates']['Row'],
          'preset_id' | 'template_id'
        > & { discord_channel_templates: TemplateRow | null })
      | null;
  };

/** チャンネル作成に必要なセッション情報 */
export const fetchCreationSession = (env: DiscordBotEnv, sessionId: string) =>
  toSingle(
    toResult<CreationSessionRow>(
      createBotDbClient(env)
        .from('game_sessions')
        .select(
          `${SESSION_COLUMNS}, schedule_date, game_schedule_time_blocks(start_at), session_channel_templates(preset_id, template_id, discord_channel_templates(name, channels))`,
        )
        .eq('game_session_id', sessionId)
        .limit(1),
    ),
  );

/** 確定済みの参加者（参加確定順） */
export const fetchConfirmedMembers = (env: DiscordBotEnv, sessionId: string) =>
  toCompleteResult<ChannelParticipantRow>(
    createBotDbClient(env)
      .from('session_participants')
      .select(MEMBER_COLUMNS)
      .eq('session_id', sessionId)
      .eq('participant_status', 'CONFIRMED')
      .order('approved_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .limit(MAX_DETAIL_ROWS),
  );

/** ユーザーの Discord ID と表示名。上限件数に達したら欠落の恐れがあるため失敗にする */
export const fetchDiscordIds = (env: DiscordBotEnv, userIds: string[]) =>
  toCompleteResult<ChannelUserRow>(
    createBotDbClient(env)
      .from('users')
      .select('user_id, discord_account_id, nickname')
      .in('user_id', userIds)
      .limit(MAX_DETAIL_ROWS),
  );

type CreationLock = {
  sessionId: string;
  guildId: string;
  templateId: string;
  templateName: string;
};

type LockOutcome =
  | { status: 'ACQUIRED' | 'DELETING' | 'IN_PROGRESS' | 'NO_GUILD' }
  | { status: 'ALREADY_EXISTS'; record: SessionChannelsRow };

/** 作り始めるときの記録。前の記録を取り直すときに、前の状態を残さない */
const creatingRecord = (lock: CreationLock, now: Date) => ({
  session_id: lock.sessionId,
  guild_id: lock.guildId,
  template_id: lock.templateId,
  template_name: lock.templateName,
  is_ready: false,
  category_id: null,
  category_name: null,
  channels: [],
  synced_members: {},
  delete_after: null,
  deletion_failed_at: null,
  last_synced_at: null,
  created_at: now.toISOString(),
  updated_at: now.toISOString(),
});

/**
 * 作成中の記録を入れて二重作成を防ぐ。
 * 作成済みなら ALREADY_EXISTS、削除中なら DELETING、作成中なら IN_PROGRESS。古い作成中の記録は取り直す。
 */
export const acquireCreationLock = async (
  env: DiscordBotEnv,
  lock: CreationLock,
  now: Date,
): Promise<Result<LockOutcome>> => {
  try {
    const client = createBotDbClient(env);
    const values = creatingRecord(lock, now);
    const inserted = await client
      .from('session_discord_channels')
      .insert(values);
    if (isNil(inserted.error)) return ok({ status: 'ACQUIRED' });
    if (inserted.error.code === FOREIGN_KEY_VIOLATION) {
      return ok({ status: 'NO_GUILD' });
    }
    if (inserted.error.code !== UNIQUE_VIOLATION) {
      return err(new Error(inserted.error.message));
    }

    const existing = await toSingle(
      toResult<SessionChannelsRow>(
        client
          .from('session_discord_channels')
          .select(
            'session_id, guild_id, is_ready, created_at, category_id, category_name, channels, deletion_requested_at',
          )
          .eq('session_id', lock.sessionId)
          .limit(1),
      ),
    );
    if (!existing.success) return existing;
    if (isNil(existing.data)) {
      return err(new Error('作成の記録が、確かめる間に消えました'));
    }
    if (existing.data.is_ready) {
      return ok(
        isNil(existing.data.deletion_requested_at)
          ? { status: 'ALREADY_EXISTS', record: existing.data }
          : { status: 'DELETING' },
      );
    }
    const staleBefore = fromEpochMs(now.getTime() - STALE_LOCK_MS);
    // カテゴリを作った（作ったかもしれない）記録は取り直さない（手掛かりを失って孤立するため）。
    // 定期処理がカテゴリごと片付けて記録を消した後に作り直せる
    if (
      parseTimestamp(existing.data.created_at) > staleBefore ||
      !isNil(existing.data.category_id) ||
      !isNil(existing.data.category_name)
    ) {
      return ok({ status: 'IN_PROGRESS' });
    }

    // 条件付き更新で、同時に取り直そうとした別リクエストと競合しないようにする
    const retaken = await toResult<{ session_id: string }>(
      client
        .from('session_discord_channels')
        .update(values)
        .eq('session_id', lock.sessionId)
        .eq('is_ready', false)
        .is('category_id', null)
        .is('category_name', null)
        .lte('created_at', staleBefore.toISOString())
        .select('session_id'),
    );
    if (!retaken.success) return retaken;
    return ok({
      status: retaken.data.length > 0 ? 'ACQUIRED' : 'IN_PROGRESS',
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('作成記録の保存で例外'));
  }
};

/**
 * Discord で手ですべて消されていた作成済みの記録を、作成中に取り直す。取り直せたら true。
 * 確かめる間に、ほかの人が取り直したか、削除を頼んでいたら、取り直さない
 */
export const retakeDeletedRecord = async (
  env: DiscordBotEnv,
  lock: CreationLock,
  deletedCategoryId: string,
  now: Date,
): Promise<Result<boolean>> => {
  const retaken = await toResult<{ session_id: string }>(
    createBotDbClient(env)
      .from('session_discord_channels')
      .update(creatingRecord(lock, now))
      .eq('session_id', lock.sessionId)
      .eq('is_ready', true)
      .eq('category_id', deletedCategoryId)
      .is('deletion_requested_at', null)
      .select('session_id'),
  );
  return retaken.success ? ok(retaken.data.length > 0) : retaken;
};

/**
 * 作成中のカテゴリとして記録する。途中で処理が打ち切られても、
 * 定期処理がカテゴリとその子チャンネルを片付けられるようにするため。
 * 作成完了の記録だけが済んで応答が届かなかったときも、作成中に戻して片付けの対象にする
 */
export const recordCategory = (
  env: DiscordBotEnv,
  sessionId: string,
  categoryId: string,
  now: Date,
) =>
  toVoidResult(
    createBotDbClient(env)
      .from('session_discord_channels')
      .update({
        category_id: categoryId,
        is_ready: false,
        updated_at: now.toISOString(),
      })
      .eq('session_id', sessionId),
  );

/**
 * これから作るカテゴリの名前を記録する。
 * ID を記録できなくても、定期処理が同じ名前のカテゴリを探して片付けられるようにするため
 */
export const recordCategoryName = (
  env: DiscordBotEnv,
  sessionId: string,
  categoryName: string,
  now: Date,
) =>
  toVoidResult(
    createBotDbClient(env)
      .from('session_discord_channels')
      .update({ category_name: categoryName, updated_at: now.toISOString() })
      .eq('session_id', sessionId)
      .eq('is_ready', false),
  );

/** 作成完了として記録する。作成中の記録が無くなっていたら失敗にする */
export const completeCreation = async (
  env: DiscordBotEnv,
  sessionId: string,
  created: {
    categoryId: string;
    categoryName: string;
    state: ChannelState;
  },
  now: Date,
): Promise<Result<void>> => {
  const updated = await toResult<{ session_id: string }>(
    createBotDbClient(env)
      .from('session_discord_channels')
      .update({
        category_id: created.categoryId,
        category_name: created.categoryName,
        channels: created.state.channels,
        synced_members: created.state.synced,
        last_synced_at: now.toISOString(),
        is_ready: true,
        updated_at: now.toISOString(),
      })
      .eq('session_id', sessionId)
      .eq('is_ready', false)
      .select('session_id'),
  );
  if (!updated.success) return updated;
  return updated.data.length > 0
    ? ok(undefined)
    : err(new Error('作成中の記録が見つかりません'));
};

/** 作成に失敗したとき、作成中の記録を消して再試行できるようにする */
export const releaseCreationLock = (env: DiscordBotEnv, sessionId: string) =>
  toVoidResult(
    createBotDbClient(env)
      .from('session_discord_channels')
      .delete()
      .eq('session_id', sessionId)
      .eq('is_ready', false),
  );

export type {
  CreationLock,
  CreationSessionRow,
  LockOutcome,
  RequesterRow,
  TemplateRow,
};
