import { equals } from 'ramda';

import { resolveGrants, toWriteGrants } from './access';
import { formatCategoryName } from './layout';

import type { SessionViewers } from './access';
import type { ChannelState, Grant, GrantAccess, StoredChannel } from './types';

/** 権限を付け外しする相手と場所。channel が null ならカテゴリ */
type PermissionTarget = {
  channel: StoredChannel | null;
  discordUserId: string;
};
/** Discord に対して行う操作（どれも1回の API 呼び出し） */
type PermissionAction = PermissionTarget &
  ({ kind: 'revoke' } | { kind: 'grant'; access: GrantAccess });

type SyncPlan = {
  actions: PermissionAction[];
  /** 新しいカテゴリ名。変えなくてよければ null */
  categoryName: string | null;
};

type SyncInput = {
  /** 最後に設定したカテゴリ名（未記録なら null） */
  categoryName: string | null;
  state: ChannelState;
  viewers: SessionViewers;
  sessionName: string;
  scheduleStarts: Date[];
};

/** いまの権限と、付けるべき権限の差分を操作にする */
const diffActions = (
  channel: StoredChannel | null,
  before: Grant[],
  after: Grant[],
): PermissionAction[] => [
  ...before
    .filter(
      (grant) =>
        !after.some((next) => next.discord_user_id === grant.discord_user_id),
    )
    .map((grant) => ({
      kind: 'revoke' as const,
      channel,
      discordUserId: grant.discord_user_id,
    })),
  ...after
    .filter((grant) => !before.some((previous) => equals(previous, grant)))
    .map((grant) => ({
      kind: 'grant' as const,
      channel,
      discordUserId: grant.discord_user_id,
      access: grant.access,
    })),
];

/**
 * 参加者・日程の変化に合わせて、チャンネルの権限とカテゴリ名をそろえる操作を組み立てる
 */
export const planChannelSync = ({
  categoryName,
  state,
  viewers,
  sessionName,
  scheduleStarts,
}: SyncInput): SyncPlan => {
  const actions = [
    ...diffActions(
      null,
      toWriteGrants(state.synced.keepers),
      toWriteGrants(viewers.keepers),
    ),
    ...state.channels.flatMap((channel) =>
      diffActions(channel, channel.granted, resolveGrants(channel, viewers)),
    ),
  ];
  const nextName = formatCategoryName(sessionName, scheduleStarts);
  return {
    // 担当が入れ替わる途中で止まっても、2人が同じ秘匿を見られる時間を作らないよう、先に外す
    actions: [
      ...actions.filter(({ kind }) => kind === 'revoke'),
      ...actions.filter(({ kind }) => kind === 'grant'),
    ],
    categoryName: nextName === categoryName ? null : nextName,
  };
};

/** セッションからいなくなった人（退会した人など）の権限を外す操作。残っている人の権限は変えない */
export const planDepartedRevocations = (
  state: ChannelState,
  viewers: SessionViewers,
): PermissionAction[] => {
  const remaining = [
    ...viewers.keepers,
    ...viewers.players,
    ...viewers.spectators,
  ];
  const revokeDeparted = (channel: StoredChannel | null, ids: string[]) =>
    ids
      .filter((discordUserId) => !remaining.includes(discordUserId))
      .map((discordUserId) => ({
        kind: 'revoke' as const,
        channel,
        discordUserId,
      }));
  return [
    ...revokeDeparted(null, state.synced.keepers),
    ...state.channels.flatMap((channel) =>
      revokeDeparted(
        channel,
        channel.granted.map(({ discord_user_id }) => discord_user_id),
      ),
    ),
  ];
};

export type { PermissionAction, SyncPlan };
