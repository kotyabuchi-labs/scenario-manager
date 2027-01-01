import type { Grant, GrantAccess, StoredChannel } from '../types';

/** 作成の記録のチャンネル。指定しなければ、PL 全員が投稿できるテキストチャンネルにする */
export const storedChannel = (
  id: string,
  overrides: Partial<StoredChannel> = {},
): StoredChannel => ({
  channel_id: id,
  name: id,
  kind: 'text',
  player_access: 'write',
  spectator_access: 'hidden',
  target: 'all',
  slot: null,
  slots: [],
  granted: [],
  ...overrides,
});

/** 権限を付けた人と、できることの一覧 */
export const grantsOf = (access: Record<string, GrantAccess>): Grant[] =>
  Object.entries(access).map(([id, value]) => ({
    discord_user_id: id,
    access: value,
  }));

/** 担当のいる番号だけを書いて、8つの番号の担当にする */
export const slotsOf = (assigned: Record<number, string>) =>
  Array.from({ length: 8 }, (_, index) => assigned[index + 1] ?? null);
