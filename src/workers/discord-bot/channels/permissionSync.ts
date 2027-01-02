import { equals, isEmpty, isNil } from 'ramda';

import {
  grantMemberPermission,
  isNotFound,
  isUnknownChannel,
  renameChannel,
  revokeMemberPermission,
  sendChannelMessage,
} from '../discordApi';
import { memberOverwrite } from './access';
import { noteFailure, spend } from './budget';
import { findNoticeChannel } from './deletion';
import { updateRecord } from './maintenanceRepository';
import { planChannelSync, planDepartedRevocations } from './sync';

import { getAppLogger } from '@/lib/logger';
import { ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';
import type { Budget, RecordOutcome } from './budget';
import type { SessionMembership } from './members';
import type { PermissionAction, SyncPlan } from './sync';
import type { ChannelRecordRow, ChannelState } from './types';

const logger = getAppLogger(['app', 'discord-bot']);

/** 同期の材料（記録から読んだ内容と、アプリ側の現在の状態） */
type SyncContext = {
  record: ChannelRecordRow;
  state: ChannelState;
  membership: Pick<SessionMembership, 'slots' | 'viewers'>;
  sessionName: string;
  scheduleStarts: Date[];
};

/** 1件の操作の結果。unreachable は、サーバーにいないため付けられなかった */
type ActionOutcome = 'applied' | 'unreachable';

const applyAction = async (
  env: DiscordBotEnv,
  action: PermissionAction,
  categoryId: string,
): Promise<Result<ActionOutcome>> => {
  const channelId = action.channel?.channel_id ?? categoryId;
  const result =
    action.kind === 'grant'
      ? await grantMemberPermission(
          env,
          channelId,
          action.discordUserId,
          memberOverwrite(action.channel?.kind ?? 'text', action.access),
        )
      : await revokeMemberPermission(env, channelId, action.discordUserId);
  // チャンネルが既に無いなら、付け外しする権限も無い
  if (result.success || isUnknownChannel(result.error)) return ok('applied');
  return action.kind === 'grant' && isNotFound(result.error)
    ? ok('unreachable')
    : result;
};

/** 済んだ操作を、いま付いている権限の記録に反映する */
const recordAction = (
  state: ChannelState,
  action: PermissionAction,
): ChannelState => {
  const { channel, discordUserId } = action;
  if (isNil(channel)) {
    const others = state.synced.keepers.filter((id) => id !== discordUserId);
    return {
      ...state,
      synced: {
        ...state.synced,
        keepers: action.kind === 'grant' ? [...others, discordUserId] : others,
      },
    };
  }
  return {
    ...state,
    channels: state.channels.map((stored) =>
      stored.channel_id === channel.channel_id
        ? {
            ...stored,
            granted: [
              ...stored.granted.filter(
                (grant) => grant.discord_user_id !== discordUserId,
              ),
              ...(action.kind === 'grant'
                ? [{ discord_user_id: discordUserId, access: action.access }]
                : []),
            ],
          }
        : stored,
    ),
  };
};

type Progress = {
  state: ChannelState;
  outcome: 'synced' | 'deferred' | 'failed';
};

/**
 * 権限の操作を順に行う。予算が尽きるか失敗したら、そこまでの状態を返す。
 * 外す操作だけは、失敗しても残りを続ける（外せないチャンネルが1つあっても、ほかを見えるままにしない）。
 * 外し残しがあれば付ける操作には進まない（担当が入れ替わるとき、2人が同じ秘匿を見られるため）
 */
const applyActions = async (
  env: DiscordBotEnv,
  { record, state: before }: Pick<SyncContext, 'record' | 'state'>,
  categoryId: string,
  actions: PermissionAction[],
  budget: Budget,
): Promise<Progress> => {
  let state = before;
  const unreachable = new Set<string>();
  let isRevokeFailed = false;
  for (const action of actions) {
    // サーバーにいない人は、どのチャンネルでも付与に失敗する。1回確かめたら残りは呼ばない
    if (action.kind === 'grant' && unreachable.has(action.discordUserId)) {
      continue;
    }
    if (action.kind === 'grant' && isRevokeFailed) break;
    if (!spend(budget, 1)) {
      return { state, outcome: budget.isRateLimited ? 'failed' : 'deferred' };
    }
    const applied = await applyAction(env, action, categoryId);
    if (!applied.success) {
      noteFailure(budget, applied.error);
      logger.warn`チャンネルの同期に失敗: ${record.session_id} ${applied.error}`;
      if (action.kind === 'grant') return { state, outcome: 'failed' };
      isRevokeFailed = true;
      continue;
    }
    if (applied.data === 'unreachable') {
      // 記録に入れず、サーバー参加後の同期で付け直す
      unreachable.add(action.discordUserId);
      continue;
    }
    state = recordAction(state, action);
  }
  return { state, outcome: isRevokeFailed ? 'failed' : 'synced' };
};

/**
 * カテゴリ名を変える。チャンネル単位の制限（2回/10分）に当たりやすいため、
 * 失敗しても権限の同期は成功扱いにし、名前は次回やり直す。変えられたら true
 */
const applyRename = async (
  env: DiscordBotEnv,
  categoryId: string,
  name: string,
  sessionId: string,
): Promise<boolean> => {
  const renamed = await renameChannel(env, categoryId, name);
  if (renamed.success || isUnknownChannel(renamed.error)) return true;
  logger.warn`カテゴリ名の変更に失敗（次回再試行）: ${sessionId} ${renamed.error}`;
  return false;
};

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

/** 権限の操作のあとに、残りの予算でカテゴリ名を変える。変えた名前か、変えていなければ null を返す */
const renameWithinBudget = async (
  env: DiscordBotEnv,
  { record }: SyncContext,
  categoryId: string,
  { categoryName }: SyncPlan,
  budget: Budget,
): Promise<{ renamedTo: string | null; isDeferred: boolean }> => {
  if (isNil(categoryName)) return { renamedTo: null, isDeferred: false };
  if (!spend(budget, 1)) return { renamedTo: null, isDeferred: true };
  const isRenamed = await applyRename(
    env,
    categoryId,
    categoryName,
    record.session_id,
  );
  return { renamedTo: isRenamed ? categoryName : null, isDeferred: false };
};

/**
 * 参加者・PC 番号・日程の変化に合わせて、権限とカテゴリ名をそろえる。
 * 予算に収まらない分は、済んだところまでを記録して次回に続きを行う
 */
export const syncSessionChannels = async (
  env: DiscordBotEnv,
  context: SyncContext,
  budget: Budget,
  now: Date,
): Promise<RecordOutcome> => {
  const { record, state, membership } = context;
  const categoryId = record.category_id;
  if (isNil(categoryId)) return 'unchanged';
  const plan = planChannelSync({
    categoryName: record.category_name,
    state,
    viewers: membership.viewers,
    sessionName: context.sessionName,
    scheduleStarts: context.scheduleStarts,
  });
  const wasDeletionScheduled = !isNil(record.delete_after);
  const hasDiscordChange = !isEmpty(plan.actions) || !isNil(plan.categoryName);
  const isChanged =
    hasDiscordChange ||
    wasDeletionScheduled ||
    !equals(membership.slots, state.synced.slots);
  if (!isChanged) return 'unchanged';

  const noticeChannel = wasDeletionScheduled
    ? findNoticeChannel(state.channels)
    : undefined;
  // 最後の記録の更新と、告知の分を先に取っておく
  const fixedCost = 1 + (isNil(noticeChannel) ? 0 : 1);
  // 1つも進められないなら、記録の更新だけに予算を使わない
  if (
    fixedCost + (hasDiscordChange ? 1 : 0) > budget.remaining ||
    !spend(budget, fixedCost)
  ) {
    return 'deferred';
  }
  if (!isNil(noticeChannel)) {
    await announceDeletionCancelled(env, context, noticeChannel.channel_id);
  }

  const progress = await applyActions(
    env,
    context,
    categoryId,
    plan.actions,
    budget,
  );
  const rename =
    progress.outcome === 'synced'
      ? await renameWithinBudget(env, context, categoryId, plan, budget)
      : { renamedTo: null, isDeferred: false };
  const saved = await updateRecord(
    env,
    record,
    {
      state: {
        ...progress.state,
        synced: { ...progress.state.synced, slots: membership.slots },
      },
      // 名前を変えられたときだけ記録する（変えられなければ次回やり直す）
      ...(isNil(rename.renamedTo) ? {} : { categoryName: rename.renamedTo }),
      // 終了後に再開されたセッションは削除予定を取り消す
      deleteAfter: null,
    },
    now,
  );
  if (!saved.success) {
    // 記録できなければ、次回は同じ差分をやり直す（どの操作も繰り返して問題ない）
    logger.error`同期結果の記録に失敗: ${record.session_id} ${saved.error}`;
    return 'failed';
  }
  return rename.isDeferred ? 'deferred' : progress.outcome;
};

/** いなくなった人の権限を外した結果 */
type DepartedRevocation = {
  /** 外したあとの状態。続けて行う削除の告知・削除に使う */
  state: ChannelState;
  outcome: RecordOutcome;
};

/**
 * 終了・中止したセッションで、いなくなった人の権限だけを外す。
 * チャンネルは削除まで残るので、退会した人がその間も読めないようにする
 */
export const revokeDepartedMembers = async (
  env: DiscordBotEnv,
  {
    record,
    state,
    membership,
  }: Omit<SyncContext, 'sessionName' | 'scheduleStarts'>,
  budget: Budget,
  now: Date,
): Promise<DepartedRevocation> => {
  const actions = planDepartedRevocations(state, membership.viewers);
  if (isNil(record.category_id) || isEmpty(actions)) {
    return { state, outcome: 'unchanged' };
  }
  // 記録の更新の分を先に取っておく。1つも外せないなら、記録の更新だけに予算を使わない
  if (budget.remaining < 2 || !spend(budget, 1)) {
    return { state, outcome: 'deferred' };
  }
  const progress = await applyActions(
    env,
    { record, state },
    record.category_id,
    actions,
    budget,
  );
  const saved = await updateRecord(env, record, { state: progress.state }, now);
  if (!saved.success) {
    logger.error`権限を外した結果の記録に失敗: ${record.session_id} ${saved.error}`;
    return { state: progress.state, outcome: 'failed' };
  }
  return progress;
};

export type { SyncContext };
