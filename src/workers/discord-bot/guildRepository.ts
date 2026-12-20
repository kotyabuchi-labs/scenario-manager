import { createBotDbClient } from './db';

import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { DiscordBotEnv } from './env';

type DiscordGuildInsert =
  Database['public']['Tables']['discord_guilds']['Insert'];

/** is_reminder_enabled を省略すると既存値を維持する（新規時は DB 既定値） */
type GuildSettings = Pick<
  DiscordGuildInsert,
  | 'guild_id'
  | 'notify_channel_id'
  | 'is_reminder_enabled'
  | 'configured_by_discord_id'
>;

/**
 * discord_guilds にサーバー設定を upsert する
 */
export const saveGuildSettings = async (
  env: DiscordBotEnv,
  settings: GuildSettings,
): Promise<Result<void>> => {
  try {
    const client = createBotDbClient(env);
    const { error } = await client
      .from('discord_guilds')
      .upsert(
        { ...settings, updated_at: new Date().toISOString() },
        { onConflict: 'guild_id' },
      );
    if (error) return err(new Error(error.message));
    return ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('サーバー設定の保存で例外'));
  }
};

export type { GuildSettings };
