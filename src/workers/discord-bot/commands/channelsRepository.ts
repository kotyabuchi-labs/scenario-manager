import { CLOSED_PHASES } from '../channels/constants';
import { createBotDbClient } from '../db';
import { toResult } from '../dbResult';

import { ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { DiscordBotEnv } from '../env';

type Tables = Database['public']['Tables'];
type SessionChoiceRow = Pick<
  Tables['game_sessions']['Row'],
  'game_session_id' | 'session_name'
>;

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
 * ユーザーが GM または作成者で、まだ終わっていないセッション（更新が新しい順）。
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
      // appUserId は DB から取った ULID のみ（利用者の入力は入らない）
      .or(`keeper_id.eq.${appUserId},created_by_id.eq.${appUserId}`)
      .not('session_phase', 'in', `(${CLOSED_PHASES.join(',')})`)
      .ilike('session_name', `%${escapeLike(query)}%`)
      .order('updated_at', { ascending: false })
      .limit(MAX_AUTOCOMPLETE_CHOICES),
  );
