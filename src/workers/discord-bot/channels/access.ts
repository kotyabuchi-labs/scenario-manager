import { OverwriteType, PermissionFlagsBits } from 'discord-api-types/v10';
import { isNotNil } from 'ramda';

import type { Slots } from './slots';
import type { Grant, GrantAccess, StoredChannel } from './types';

/** 参加者がチャンネルでできること（テキスト・ボイス共通で付与する） */
const WRITE_ALLOW =
  PermissionFlagsBits.ViewChannel |
  PermissionFlagsBits.SendMessages |
  PermissionFlagsBits.ReadMessageHistory |
  PermissionFlagsBits.Connect |
  PermissionFlagsBits.Speak;
/**
 * Bot は後から名前を変えたり削除したりするため、チャンネルの管理も付ける。
 * 「ロールの管理」は管理者しか上書きに入れられないので、サーバー全体の権限に任せる
 */
export const BOT_ALLOW = WRITE_ALLOW | PermissionFlagsBits.ManageChannels;

/**
 * Bot がサーバー全体で持つ必要のある権限と、Discord の画面での名前。
 * Discord は、Bot 自身が持つ権限しか、上書きで許可・拒否させない
 */
export const REQUIRED_BOT_PERMISSIONS = [
  { bit: PermissionFlagsBits.ViewChannel, name: 'チャンネルを見る' },
  { bit: PermissionFlagsBits.SendMessages, name: 'メッセージを送信' },
  {
    bit: PermissionFlagsBits.SendMessagesInThreads,
    name: 'スレッドでメッセージを送信',
  },
  { bit: PermissionFlagsBits.CreatePublicThreads, name: '公開スレッドの作成' },
  {
    bit: PermissionFlagsBits.CreatePrivateThreads,
    name: '非公開スレッドの作成',
  },
  { bit: PermissionFlagsBits.ReadMessageHistory, name: 'メッセージ履歴を読む' },
  { bit: PermissionFlagsBits.Connect, name: '接続' },
  { bit: PermissionFlagsBits.Speak, name: '発言' },
  { bit: PermissionFlagsBits.Stream, name: '動画' },
  { bit: PermissionFlagsBits.ManageChannels, name: 'チャンネルの管理' },
  { bit: PermissionFlagsBits.ManageRoles, name: 'ロールの管理' },
] as const;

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
  access: GrantAccess,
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
  'player_access' | 'spectator_access' | 'target' | 'slots'
>;

/** チャンネルを見せる人と、できることを決める */
export const resolveGrants = (
  { player_access, spectator_access, target, slots: targets }: ChannelRule,
  { keepers, players, spectators, slots }: SessionViewers,
): Grant[] => {
  const targetPlayers =
    target === 'all'
      ? players
      : targets.map((slot) => slots[slot - 1]).filter(isNotNil);
  const grant = (
    discordUserIds: string[],
    access: StoredChannel['player_access'],
  ): Grant[] =>
    access === 'hidden'
      ? []
      : discordUserIds
          .filter((id) => !keepers.includes(id))
          .map((id) => ({ discord_user_id: id, access }));

  return [
    ...toWriteGrants(keepers),
    ...grant(targetPlayers, player_access),
    ...grant(spectators, spectator_access),
  ];
};

export type { SessionViewers };
