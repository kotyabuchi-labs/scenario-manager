import { z } from 'zod';

import { SESSION_CHANNEL_TEMPLATE_IDS } from './templates';

/** ULID（26文字） */
export const appIdSchema = z.string().length(26);
/** Discord の Snowflake */
const snowflakeSchema = z.string().regex(/^\d{17,20}$/);

/**
 * チャンネル作成 RPC の入力。appUserId は操作したアプリのユーザー（アプリ側で認証済み）。
 * RPC はアプリからしか呼べないが、型の保証が無いため形を確かめる
 */
export const createSessionChannelsInputSchema = z.object({
  sessionId: appIdSchema,
  guildId: snowflakeSchema,
  templateId: z.enum(SESSION_CHANNEL_TEMPLATE_IDS),
  appUserId: appIdSchema,
});

export type CreateSessionChannelsInput = z.infer<
  typeof createSessionChannelsInputSchema
>;

/** session_discord_channels.channels に保存する1件 */
export const storedChannelSchema = z.object({
  channel_id: z.string(),
  name: z.string(),
  kind: z.enum(['text', 'voice']),
  audience: z.enum(['players', 'members', 'per_player']),
  slot: z.number().int().positive().nullable(),
  assigned_discord_user_id: z.string().nullable(),
});

/** session_discord_channels.synced_members（権限を付けた Discord ユーザー） */
export const memberSetsSchema = z.object({
  keepers: z.array(z.string()).default([]),
  players: z.array(z.string()).default([]),
  spectators: z.array(z.string()).default([]),
});

export type StoredChannel = z.infer<typeof storedChannelSchema>;
export type MemberSets = z.infer<typeof memberSetsSchema>;
