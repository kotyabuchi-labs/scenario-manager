import { isNil } from 'ramda';
import { z } from 'zod';

import { channelTemplatePresetIdSchema } from '@/lib/channelTemplates/presets';
import { channelAccessSchema } from '@/lib/channelTemplates/schema';
import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';

/** ULID（26文字） */
export const appIdSchema = z.string().length(26);
/** Discord の Snowflake */
export const snowflakeSchema = z.string().regex(/^\d{17,20}$/);
/** 続きを確かめる位置 */
export const offsetSchema = z.number().int().min(0);
/** 既定のテンプレートの ID か、利用者が作ったテンプレートの ID（ULID） */
const templateIdSchema = z.union([channelTemplatePresetIdSchema, appIdSchema]);

/**
 * チャンネル作成 RPC の入力。appUserId は操作したアプリのユーザー（アプリ側で認証済み）。
 * RPC はアプリからしか呼べないが、型の保証が無いため形を確かめる
 */
export const createSessionChannelsInputSchema = z.object({
  sessionId: appIdSchema,
  guildId: snowflakeSchema,
  /** null なら、セッションに選ばれている構成を使う */
  templateId: templateIdSchema.nullable(),
  appUserId: appIdSchema,
});

export type CreateSessionChannelsInput = z.infer<
  typeof createSessionChannelsInputSchema
>;

/** 権限を付けた人ができること。read は閲覧だけで、投稿できない */
const grantAccessSchema = z.enum(['write', 'read']);

/** チャンネルに付けた、1人分の権限 */
const grantSchema = z.object({
  discord_user_id: z.string(),
  access: grantAccessSchema,
});

/** session_discord_channels.channels に保存する1件 */
const storedChannelSchema = z.object({
  channel_id: z.string(),
  name: z.string(),
  kind: z.enum(['text', 'voice']),
  player_access: channelAccessSchema,
  spectator_access: channelAccessSchema,
  /** player_access の対象。all はプレイヤー全員、slots は番号の担当だけ */
  target: z.enum(['all', 'slots']),
  /** プレイヤーの番号ごとに作ったチャンネルの番号 */
  slot: z.number().int().positive().nullable(),
  /** target が slots のときの番号 */
  slots: z.array(z.number().int().positive()),
  /** いま権限を付けている人 */
  granted: z.array(grantSchema),
});

const channelIdsSchema = z.array(z.object({ channel_id: z.string() }));

/** 作成の記録から、チャンネルの ID だけを読む。形が想定と違えば null */
export const parseChannelIds = (channels: unknown): string[] | null => {
  const parsed = channelIdsSchema.safeParse(channels);
  return parsed.success
    ? parsed.data.map(({ channel_id }) => channel_id)
    : null;
};

/** session_discord_channels.synced_members。チャンネルごとの権限は channels が持つ */
const syncStateSchema = z.object({
  /** カテゴリの権限を付けている Discord ユーザー */
  keepers: z.array(z.string()),
  /** PC 番号の担当のアプリのユーザー（PC1 が先頭） */
  slots: z.array(z.string().nullable()),
});

export type GrantAccess = z.infer<typeof grantAccessSchema>;
export type Grant = z.infer<typeof grantSchema>;
export type StoredChannel = z.infer<typeof storedChannelSchema>;
export type SyncState = z.infer<typeof syncStateSchema>;

/** 作成の記録から読んだ、チャンネルと権限の状態 */
export type ChannelState = { channels: StoredChannel[]; synced: SyncState };

const channelStateSchema = z.object({
  channels: z.array(storedChannelSchema),
  synced: syncStateSchema,
});

/**
 * テンプレートの編集機能を出す前（2026-12）に作った記録。
 * 権限を付けた人を役割ごとにまとめて持ち、投稿できないチャンネルは無い
 */
const earlierChannelStateSchema = z.object({
  channels: z.array(
    z.object({
      channel_id: z.string(),
      name: z.string(),
      kind: z.enum(['text', 'voice']),
      audience: z.enum(['players', 'members', 'per_player']),
      slot: z.number().int().positive().nullable(),
      assigned_discord_user_id: z.string().nullable(),
    }),
  ),
  synced: z.object({
    keepers: z.array(z.string()).default([]),
    players: z.array(z.string()).default([]),
    spectators: z.array(z.string()).default([]),
  }),
});

type EarlierChannelState = z.infer<typeof earlierChannelStateSchema>;
type LinkedUser = { user_id: string; discord_account_id: string | null };

const fromEarlier = (
  { channels, synced }: EarlierChannelState,
  users: LinkedUser[],
): ChannelState => ({
  channels: channels.map(
    ({ assigned_discord_user_id, audience, ...channel }) => {
      const players =
        audience === 'per_player'
          ? synced.players.filter((id) => id === assigned_discord_user_id)
          : synced.players;
      const spectators = audience === 'members' ? synced.spectators : [];
      return {
        ...channel,
        player_access: 'write',
        spectator_access: audience === 'members' ? 'write' : 'hidden',
        target: audience === 'per_player' ? 'slots' : 'all',
        slots:
          audience === 'per_player' && !isNil(channel.slot)
            ? [channel.slot]
            : [],
        granted: [...synced.keepers, ...players, ...spectators].map((id) => ({
          discord_user_id: id,
          access: 'write',
        })),
      };
    },
  ),
  synced: {
    keepers: synced.keepers,
    slots: Array.from({ length: MAX_PLAYER_SLOTS }, (_, index) => {
      const assigned = channels.find(
        ({ slot }) => slot === index + 1,
      )?.assigned_discord_user_id;
      return isNil(assigned)
        ? null
        : (users.find((user) => user.discord_account_id === assigned)
            ?.user_id ?? null);
    }),
  },
});

/** 作成の記録を読む。形が想定と違えば null */
export const parseChannelState = (
  record: { channels: unknown; synced_members: unknown },
  users: LinkedUser[],
): ChannelState | null => {
  const input = { channels: record.channels, synced: record.synced_members };
  const current = channelStateSchema.safeParse(input);
  if (current.success) return current.data;
  const earlier = earlierChannelStateSchema.safeParse(input);
  return earlier.success ? fromEarlier(earlier.data, users) : null;
};
