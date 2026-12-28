import { OverwriteType, PermissionFlagsBits } from 'discord-api-types/v10';
import { isNil, isNotNil } from 'ramda';

import type { Slots } from './slots';
import type { ChannelAccess, Grant, StoredChannel } from './types';

/** 参加者がチャンネルでできること（テキスト・ボイス共通で付与する） */
const WRITE_ALLOW =
  PermissionFlagsBits.ViewChannel |
  PermissionFlagsBits.SendMessages |
  PermissionFlagsBits.ReadMessageHistory |
  PermissionFlagsBits.Connect |
  PermissionFlagsBits.Speak;
/** Bot は後から名前・権限を変えたり削除したりするため管理権限も付ける */
export const BOT_ALLOW =
  WRITE_ALLOW |
  PermissionFlagsBits.ManageChannels |
  PermissionFlagsBits.ManageRoles;

type Permissions = { allow: bigint; deny: bigint };

const WRITE: Permissions = { allow: WRITE_ALLOW, deny: BigInt(0) };
/** 閲覧だけ。サーバーのロールが許していても投稿できないように、許可を外すだけでなく拒否する */
const READ: Record<StoredChannel['kind'], Permissions> = {
  text: {
    allow:
      PermissionFlagsBits.ViewChannel | PermissionFlagsBits.ReadMessageHistory,
    // 投稿の拒否はスレッドに効かないので、スレッドの作成と投稿も拒否する
    deny:
      PermissionFlagsBits.SendMessages |
      PermissionFlagsBits.SendMessagesInThreads |
      PermissionFlagsBits.CreatePublicThreads |
      PermissionFlagsBits.CreatePrivateThreads,
  },
  voice: {
    allow:
      PermissionFlagsBits.ViewChannel |
      PermissionFlagsBits.ReadMessageHistory |
      PermissionFlagsBits.Connect,
    deny:
      PermissionFlagsBits.Speak |
      PermissionFlagsBits.Stream |
      PermissionFlagsBits.SendMessages,
  },
};

type MemberOverwrite = {
  type: OverwriteType.Member;
  allow: string;
  deny: string;
};

/** メンバー1人に付ける権限 */
export const memberOverwrite = (
  kind: StoredChannel['kind'],
  access: ChannelAccess,
): MemberOverwrite => {
  const { allow, deny } = access === 'write' ? WRITE : READ[kind];
  return {
    type: OverwriteType.Member,
    allow: allow.toString(),
    deny: deny.toString(),
  };
};

/** チャンネルを見られる人（Discord ユーザー ID）。1人は1つの役割だけに入る */
type SessionViewers = {
  /** 進行役。すべてのチャンネルで投稿できる */
  keepers: string[];
  players: string[];
  spectators: string[];
  /** PC 番号の担当のプレイヤー */
  slots: Slots;
};

/** 投稿できる権限を付ける人の一覧にする */
export const toWriteGrants = (discordUserIds: string[]): Grant[] =>
  discordUserIds.map((id) => ({ discord_user_id: id, access: 'write' }));

type ChannelRule = Pick<
  StoredChannel,
  'audience' | 'read_only' | 'slot' | 'slots'
>;

/** 進行役のほかに、チャンネルを見られる人 */
const listViewers = (
  { audience, slot, slots: targets }: ChannelRule,
  { players, spectators, slots }: SessionViewers,
): string[] => {
  switch (audience) {
    case 'members':
      return [...players, ...spectators];
    case 'players':
      return players;
    case 'per_player':
      return isNil(slot) ? [] : [slots[slot - 1]].filter(isNotNil);
    case 'slots':
      return targets.map((target) => slots[target - 1]).filter(isNotNil);
  }
};

/** チャンネルを見せる人と、できることを決める */
export const resolveGrants = (
  channel: ChannelRule,
  viewers: SessionViewers,
): Grant[] => {
  const { keepers } = viewers;
  return [
    ...toWriteGrants(keepers),
    ...listViewers(channel, viewers)
      .filter((id) => !keepers.includes(id))
      .map(
        (id): Grant => ({
          discord_user_id: id,
          access: channel.read_only ? 'read' : 'write',
        }),
      ),
  ];
};

export type { SessionViewers };
