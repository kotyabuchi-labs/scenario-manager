import { difference, isNil, uniq } from 'ramda';

import { formatCategoryName } from './layout';

import type { MemberSets, StoredChannel } from './types';

/** Discord に対して行う操作（どれも1回の API 呼び出し） */
type SyncAction =
  | { kind: 'grant'; channelId: string; discordUserId: string }
  | { kind: 'revoke'; channelId: string; discordUserId: string }
  | { kind: 'rename'; channelId: string; name: string };

type SyncPlan = {
  actions: SyncAction[];
  /** PC 割り当てを更新したチャンネル一覧 */
  channels: StoredChannel[];
  /** 操作がすべて成功した後に記録する、権限を付けた人 */
  syncedMembers: MemberSets;
  categoryName: string;
};

type SyncInput = {
  categoryId: string;
  /** 最後に設定したカテゴリ名（未記録なら null） */
  categoryName: string | null;
  channels: StoredChannel[];
  /** 前回までに権限を付けた人 */
  synced: MemberSets;
  /** 現在の確定済みメンバー（Discord 連携済み） */
  current: MemberSets;
  sessionName: string;
  scheduleStarts: Date[];
};

/** GM を優先し、同じ人が複数の役割に入らないようにする */
export const normalizeMembers = (members: MemberSets): MemberSets => {
  const keepers = uniq(members.keepers);
  const players = uniq(members.players).filter((id) => !keepers.includes(id));
  const spectators = uniq(members.spectators).filter(
    (id) => !keepers.includes(id) && !players.includes(id),
  );
  return { keepers, players, spectators };
};

/** GM 以外でそのチャンネルを見られる人 */
const viewersOf = (channel: StoredChannel, members: MemberSets): string[] => {
  if (channel.audience === 'per_player') {
    // 権限を付けられなかった PL（記録から外した人）は割り当て済みでも閲覧者に数えない。
    // 次回の同期で付与をやり直すため
    const assigned = channel.assigned_discord_user_id;
    return !isNil(assigned) && members.players.includes(assigned)
      ? [assigned]
      : [];
  }
  return channel.audience === 'members'
    ? [...members.players, ...members.spectators]
    : members.players;
};

/**
 * PC 別チャンネルの割り当てを更新する。
 * 確定のままの PL は同じチャンネルを使い続け、空いたチャンネルに新しい PL を参加確定順に入れる
 */
const reassignPlayerChannels = (
  channels: StoredChannel[],
  players: string[],
): StoredChannel[] => {
  const kept = channels.map((channel) =>
    channel.audience === 'per_player' &&
    !isNil(channel.assigned_discord_user_id) &&
    !players.includes(channel.assigned_discord_user_id)
      ? { ...channel, assigned_discord_user_id: null }
      : channel,
  );
  const assigned = kept.flatMap((channel) =>
    isNil(channel.assigned_discord_user_id)
      ? []
      : [channel.assigned_discord_user_id],
  );
  const waiting = players.filter((id) => !assigned.includes(id));
  return kept.map((channel) => {
    if (
      channel.audience !== 'per_player' ||
      !isNil(channel.assigned_discord_user_id)
    ) {
      return channel;
    }
    const next = waiting.shift();
    return isNil(next)
      ? channel
      : { ...channel, assigned_discord_user_id: next };
  });
};

/** 前後の閲覧者の差分を、付与・取り消しの操作にする */
const diffActions = (
  channelId: string,
  before: string[],
  after: string[],
): SyncAction[] => [
  ...difference(after, before).map(
    (discordUserId): SyncAction => ({
      kind: 'grant',
      channelId,
      discordUserId,
    }),
  ),
  ...difference(before, after).map(
    (discordUserId): SyncAction => ({
      kind: 'revoke',
      channelId,
      discordUserId,
    }),
  ),
];

/**
 * 参加者・日程の変化に合わせて、チャンネルの権限とカテゴリ名をそろえる操作を組み立てる
 */
export const planChannelSync = (input: SyncInput): SyncPlan => {
  const before = normalizeMembers(input.synced);
  const after = normalizeMembers(input.current);
  const channels = reassignPlayerChannels(input.channels, after.players);

  const categoryActions = diffActions(
    input.categoryId,
    before.keepers,
    after.keepers,
  );
  const channelActions = channels.flatMap((channel) => {
    const previous = input.channels.find(
      (c) => c.channel_id === channel.channel_id,
    );
    return diffActions(
      channel.channel_id,
      [
        ...before.keepers,
        ...(isNil(previous) ? [] : viewersOf(previous, before)),
      ],
      [...after.keepers, ...viewersOf(channel, after)],
    );
  });

  const categoryName = formatCategoryName(
    input.sessionName,
    input.scheduleStarts,
  );
  const renameActions: SyncAction[] =
    categoryName === input.categoryName
      ? []
      : [{ kind: 'rename', channelId: input.categoryId, name: categoryName }];

  return {
    // カテゴリ名の変更はチャンネルごとに 2回/10分 の制限があり失敗しやすいため最後に回す
    actions: [...categoryActions, ...channelActions, ...renameActions],
    channels,
    syncedMembers: after,
    categoryName,
  };
};

export type { SyncAction, SyncPlan };
