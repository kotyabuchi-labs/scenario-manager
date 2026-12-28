import { equals, isEmpty, isNil } from 'ramda';

import {
  grantMemberPermission,
  isNotFound,
  isUnknownChannel,
  renameChannel,
  revokeMemberPermission,
  sendChannelMessage,
} from '../discordApi';
import {
  FIXED_DB_REQUESTS,
  MAX_SUBREQUESTS,
  noteFailure,
  spend,
} from './budget';
import { MEMBER_ALLOW } from './layout';
import { updateRecord } from './maintenanceRepository';
import { planChannelSync } from './sync';

import { getAppLogger } from '@/lib/logger';
import { ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';
import type { Budget, RecordOutcome } from './budget';
import type { SyncAction } from './sync';
import type { ChannelRecordRow, MemberSets, StoredChannel } from './types';

const logger = getAppLogger(['app', 'discord-bot']);

/** 同期の材料（記録から読んだ内容と、アプリ側の現在の状態） */
type SyncContext = {
  record: ChannelRecordRow;
  channels: StoredChannel[];
  synced: MemberSets;
  current: MemberSets;
  sessionName: string;
  scheduleStarts: Date[];
};

/** 1件の操作を実行する。権限を付けられなかったメンバーを返す（チャンネルが既に無いのは成功扱い） */
const applyAction = async (
  env: DiscordBotEnv,
  action: Exclude<SyncAction, { kind: 'rename' }>,
): Promise<Result<{ unreachable: string | null }>> => {
  const result =
    action.kind === 'grant'
      ? await grantMemberPermission(
          env,
          action.channelId,
          action.discordUserId,
          MEMBER_ALLOW,
        )
      : await revokeMemberPermission(
          env,
          action.channelId,
          action.discordUserId,
        );
  if (result.success || isUnknownChannel(result.error)) {
    return ok({ unreachable: null });
  }
  // サーバーにいない人には付与できない。記録から外し、サーバー参加後の同期で付け直す
  if (action.kind === 'grant' && isNotFound(result.error)) {
    return ok({ unreachable: action.discordUserId });
  }
  return result;
};

/**
 * カテゴリ名を変える。チャンネル単位の制限（2回/10分）に当たりやすいため、
 * 失敗しても権限の同期は成功扱いにし、名前は次回やり直す。変えられたら true
 */
const applyRename = async (
  env: DiscordBotEnv,
  action: Extract<SyncAction, { kind: 'rename' }>,
  sessionId: string,
): Promise<boolean> => {
  const renamed = await renameChannel(env, action.channelId, action.name);
  if (renamed.success || isUnknownChannel(renamed.error)) return true;
  logger.warn`カテゴリ名の変更に失敗（次回再試行）: ${sessionId} ${renamed.error}`;
  return false;
};

/** 付与できなかった人を、権限を付けた人の記録から外す */
const withoutMembers = (members: MemberSets, ids: string[]): MemberSets => ({
  keepers: members.keepers.filter((id) => !ids.includes(id)),
  players: members.players.filter((id) => !ids.includes(id)),
  spectators: members.spectators.filter((id) => !ids.includes(id)),
});

/** 終了後に再開されたセッションへ、削除予定の取り消しを知らせる（失敗してもログのみ） */
const announceDeletionCancelled = async (
  env: DiscordBotEnv,
  context: SyncContext,
  channelId: string,
): Promise<void> => {
  const sent = await sendChannelMessage(env, channelId, {
    content:
      'セッションが再開されたため、チャンネルの削除予定を取り消しました。',
  });
  if (!sent.success) {
    logger.warn`削除予定の取り消しの告知に失敗: ${context.record.session_id} ${sent.error}`;
  }
};

/** 参加者・日程の変化に合わせて権限とカテゴリ名をそろえる */
export const syncSessionChannels = async (
  env: DiscordBotEnv,
  context: SyncContext,
  budget: Budget,
  now: Date,
): Promise<RecordOutcome> => {
  const { record } = context;
  if (isNil(record.category_id)) return 'unchanged';
  const plan = planChannelSync({
    categoryId: record.category_id,
    categoryName: record.category_name,
    channels: context.channels,
    synced: context.synced,
    current: context.current,
    sessionName: context.sessionName,
    scheduleStarts: context.scheduleStarts,
  });
  const wasDeletionScheduled = !isNil(record.delete_after);
  const isChanged =
    !isEmpty(plan.actions) ||
    !equals(plan.channels, context.channels) ||
    wasDeletionScheduled;
  if (!isChanged) return 'unchanged';

  const noticeChannel = wasDeletionScheduled
    ? context.channels.find((c) => c.kind === 'text')
    : undefined;
  const cost = plan.actions.length + (isNil(noticeChannel) ? 0 : 1) + 1;
  if (!spend(budget, cost)) {
    if (cost > MAX_SUBREQUESTS - FIXED_DB_REQUESTS) {
      logger.warn`同期の操作が多すぎて1回の実行に収まりません: ${record.session_id} ${plan.actions.length}件`;
    }
    return 'deferred';
  }

  const unreachable: string[] = [];
  // 名前を変えられたときだけ記録する（変えられなければ次回やり直す）
  let renamedTo: string | undefined;
  for (const action of plan.actions) {
    if (budget.isRateLimited) return 'failed';
    if (action.kind === 'rename') {
      if (await applyRename(env, action, record.session_id)) {
        renamedTo = action.name;
      }
      continue;
    }
    // サーバーにいない人は、どのチャンネルでも付与に失敗する。1回確かめたら残りは呼ばない
    if (action.kind === 'grant' && unreachable.includes(action.discordUserId)) {
      continue;
    }
    const applied = await applyAction(env, action);
    if (!applied.success) {
      // 記録を更新しないことで、次回は同じ差分を最初からやり直す（どの操作も繰り返して問題ない）
      noteFailure(budget, applied.error);
      logger.warn`チャンネルの同期に失敗: ${record.session_id} ${applied.error}`;
      return 'failed';
    }
    if (!isNil(applied.data.unreachable)) {
      unreachable.push(applied.data.unreachable);
    }
  }
  if (!isNil(noticeChannel)) {
    await announceDeletionCancelled(env, context, noticeChannel.channel_id);
  }

  const saved = await updateRecord(
    env,
    record.session_id,
    {
      channels: plan.channels,
      syncedMembers: withoutMembers(plan.syncedMembers, unreachable),
      ...(isNil(renamedTo) ? {} : { categoryName: renamedTo }),
      // 終了後に再開されたセッションは削除予定を取り消す
      deleteAfter: null,
    },
    now,
  );
  if (!saved.success) {
    logger.error`同期結果の記録に失敗: ${record.session_id} ${saved.error}`;
    return 'failed';
  }
  return 'synced';
};

export type { SyncContext };
