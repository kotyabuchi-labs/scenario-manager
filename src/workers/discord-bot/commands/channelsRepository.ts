import { isNil } from 'ramda';

import { CLOSED_PHASES } from '../channels/constants';
import { createBotDbClient } from '../db';
import { toResult } from '../dbResult';

import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { DiscordBotEnv } from '../env';

type Tables = Database['public']['Tables'];
type SessionChoiceRow = Pick<
  Tables['game_sessions']['Row'],
  'game_session_id' | 'session_name'
>;

/** 削除するセッションの候補。同じ名前のセッションを日程で見分ける */
type DeletionChoiceRow = SessionChoiceRow &
  Pick<Tables['game_sessions']['Row'], 'schedule_date'>;

/** オートコンプリートの候補数の上限（Discord の仕様） */
const MAX_AUTOCOMPLETE_CHOICES = 25;

/** LIKE の特殊文字をエスケープして、入力をそのままの文字列として検索する */
const escapeLike = (text: string): string => text.replace(/[\\%_]/g, '\\$&');

/** Discord ユーザーに紐づくアプリのユーザー ID（未連携なら null） */
export const fetchAppUserIdByDiscordId = async (
  env: DiscordBotEnv,
  discordUserId: string,
): Promise<Result<string | null>> => {
  const users = await toResult<{ user_id: string }>(
    createBotDbClient(env)
      .from('users')
      .select('user_id')
      .eq('discord_account_id', discordUserId)
      .limit(1),
  );
  return users.success ? ok(users.data[0]?.user_id ?? null) : users;
};

/**
 * ユーザーが主催者で、まだ終わっていないセッション（更新が新しい順）。
 * 名前の部分一致で絞り込む
 */
export const fetchManagedSessions = (
  env: DiscordBotEnv,
  appUserId: string,
  query: string,
) =>
  toResult<SessionChoiceRow>(
    createBotDbClient(env)
      .from('game_sessions')
      .select('game_session_id, session_name')
      .contains('manager_ids', [appUserId])
      .not('session_phase', 'in', `(${CLOSED_PHASES.join(',')})`)
      .ilike('session_name', `%${escapeLike(query)}%`)
      .order('updated_at', { ascending: false })
      .limit(MAX_AUTOCOMPLETE_CHOICES),
  );

/**
 * ユーザーが主催者で、そのサーバーに作成済みのチャンネルがあるセッション（更新が新しい順）。
 * 終了・中止したものも、自動で削除される前に消せるように含める。名前の部分一致で絞り込む
 */
export const fetchSessionsWithChannels = (
  env: DiscordBotEnv,
  appUserId: string,
  guildId: string,
  query: string,
) =>
  toResult<DeletionChoiceRow>(
    createBotDbClient(env)
      .from('game_sessions')
      .select(
        'game_session_id, session_name, schedule_date, session_discord_channels!inner(session_id)',
      )
      .contains('manager_ids', [appUserId])
      .eq('session_discord_channels.guild_id', guildId)
      .eq('session_discord_channels.is_ready', true)
      .ilike('session_name', `%${escapeLike(query)}%`)
      .order('updated_at', { ascending: false })
      .limit(MAX_AUTOCOMPLETE_CHOICES),
  );

/** 削除を確認するセッションと、その作成の記録（無ければ null） */
type DeletionTargetRow = Pick<
  Tables['game_sessions']['Row'],
  'session_name' | 'session_phase' | 'manager_ids' | 'schedule_date'
> & {
  session_discord_channels: Pick<
    Tables['session_discord_channels']['Row'],
    | 'guild_id'
    | 'is_ready'
    | 'category_id'
    | 'channels'
    | 'deletion_requested_at'
  > | null;
};

export const fetchDeletionTarget = async (
  env: DiscordBotEnv,
  sessionId: string,
): Promise<Result<DeletionTargetRow | null>> => {
  const sessions = await toResult<DeletionTargetRow>(
    createBotDbClient(env)
      .from('game_sessions')
      .select(
        'session_name, session_phase, manager_ids, schedule_date, session_discord_channels(guild_id, is_ready, category_id, channels, deletion_requested_at)',
      )
      .eq('game_session_id', sessionId)
      .limit(1),
  );
  return sessions.success ? ok(sessions.data[0] ?? null) : sessions;
};

type DeletionRequestOutcome =
  | 'REQUESTED'
  | 'NOT_MANAGER'
  | 'NOT_CREATED'
  /** 確認したあとに作り直された */
  | 'RECREATED';

/** write_session_channel_deletion が返すエラーコード */
const DELETION_REFUSALS: Record<string, DeletionRequestOutcome> = {
  '42501': 'NOT_MANAGER',
  PT404: 'NOT_CREATED',
  PT409: 'RECREATED',
};

/** 確認したカテゴリの削除を頼む。主催者か・作り直されていないかは DB の関数が確かめる */
export const requestChannelDeletion = async (
  env: DiscordBotEnv,
  request: { sessionId: string; appUserId: string; categoryId: string },
): Promise<Result<DeletionRequestOutcome>> => {
  try {
    const { error } = await createBotDbClient(env).rpc(
      'write_session_channel_deletion',
      {
        p_session_id: request.sessionId,
        p_user_id: request.appUserId,
        p_category_id: request.categoryId,
      },
    );
    if (isNil(error)) return ok('REQUESTED');
    const refusal = DELETION_REFUSALS[error.code];
    return isNil(refusal) ? err(new Error(error.message)) : ok(refusal);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('削除の依頼で例外'));
  }
};

type TemplateChoiceRow = Pick<
  Tables['discord_channel_templates']['Row'],
  'template_id' | 'name'
>;

/** Discord ユーザーが作ったテンプレート（更新が新しい順。1人20個まで） */
export const fetchOwnTemplates = (env: DiscordBotEnv, discordUserId: string) =>
  toResult<TemplateChoiceRow>(
    createBotDbClient(env)
      .from('discord_channel_templates')
      .select('template_id, name, users!inner(user_id)')
      .eq('users.discord_account_id', discordUserId)
      .order('updated_at', { ascending: false })
      .limit(MAX_AUTOCOMPLETE_CHOICES),
  );

export type { DeletionRequestOutcome, DeletionTargetRow, SessionChoiceRow };
