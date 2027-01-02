import { isEmpty, isNil } from 'ramda';

import { isForbidden } from '../discordApi';
import { MINUTE_MS } from '../notifications/constants';
import { createBudget, spend } from './budget';
import { deleteCreatedChannels, saveDeletionProgress } from './deletion';
import {
  fetchRequestedDeletion,
  fetchRequestedDeletions,
  updateRecord,
} from './maintenanceRepository';
import { parseChannelState } from './schema';

import { fromEpochMs, parseTimestamp } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';

import type { DiscordBotEnv } from '../env';
import type { Budget } from './budget';
import type { ChannelRecordRow } from './types';

const logger = getAppLogger(['app', 'discord-bot']);

/**
 * 1分ごとの処理が拾うまでに空ける時間。頼まれてすぐに始めた削除（最長30秒で打ち切られる）と、
 * 同時に動かないようにする
 */
const PICK_UP_DELAY_MS = MINUTE_MS;
/** 頼まれてからこの時間で消し終わらなければ、あきらめて主催者に知らせる */
const GIVE_UP_MS = 10 * MINUTE_MS;
/** 1分ごとの処理で見る記録の数。1回の予算で消せるのは、大きいもので1つ、小さいもので数個 */
const MAX_REQUESTED_PER_RUN = 5;
/**
 * チャンネルを消すほかに必要な呼び出しの数。いちばん多いのは Discord のコマンドから頼まれたときで、
 * 利用者とセッションの取得・依頼（頼み直しを含めて2回）・記録の取得・返信の6回。1分ごとの処理は、記録の取得の1回だけ
 */
const FIXED_REQUESTS = 8;

/** 頼まれた削除を1回進めた結果 */
type RequestedDeletionOutcome =
  /** 削除を頼まれていない（先に終わったときを含む） */
  | { status: 'notRequested' }
  | { status: 'deleted' }
  /** あきらめた。remainingCount は残ったチャンネルの数で、0ならカテゴリだけが残っている */
  | { status: 'stopped'; remainingCount: number }
  /** 記録の形が読めず、何も消さずにあきらめた */
  | { status: 'unreadable' }
  /** 残りは1分ごとの処理が続ける */
  | { status: 'continuing' };

/** 頼まれた削除を、予算の続く限り進める。時間帯や使用中かどうかは見ない */
const deleteRequested = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  budget: Budget,
  now: Date,
): Promise<RequestedDeletionOutcome> => {
  // 結果の記録の分を先に取っておく
  if (!spend(budget, 1)) return { status: 'continuing' };
  // 前の形の記録で PC 番号の担当を引き継ぐための利用者は、消すだけなら要らない
  const state = parseChannelState(record, []);
  if (isNil(state)) {
    logger.error`チャンネル記録の形が不正なため削除できません: ${record.session_id}`;
    const stopped = await updateRecord(
      env,
      record,
      { isDeletionStopped: true },
      now,
    );
    if (!stopped.success) {
      logger.error`削除をあきらめた記録に失敗: ${record.session_id} ${stopped.error}`;
      return { status: 'continuing' };
    }
    return { status: 'unreadable' };
  }
  const progress = await deleteCreatedChannels(
    env,
    record,
    state.channels,
    budget,
  );
  // 予算が足りずに試していないだけなら、時間がたっていてもあきらめない
  const isExpired =
    !isEmpty(progress.failures) &&
    !isNil(record.deletion_requested_at) &&
    now.getTime() - parseTimestamp(record.deletion_requested_at).getTime() >=
      GIVE_UP_MS;
  // 権限の不足は待っても直らない。ただし、まだ試していない分があれば、次の回で試してから決める
  const isBlocked = progress.failures.some(isForbidden) && !progress.hasUntried;
  const isStopped = !progress.isAllDeleted && (isExpired || isBlocked);
  const isSaved = await saveDeletionProgress(
    env,
    record,
    { progress, synced: state.synced, isStopped },
    now,
  );
  if (!isSaved) return { status: 'continuing' };
  if (progress.isAllDeleted) return { status: 'deleted' };
  return isStopped
    ? { status: 'stopped', remainingCount: progress.remaining.length }
    : { status: 'continuing' };
};

/** 頼まれた削除をすぐに始める。頼まれていないセッションでは何もしない */
export const startRequestedDeletion = async (
  env: DiscordBotEnv,
  sessionId: string,
  now: Date = new Date(),
): Promise<RequestedDeletionOutcome> => {
  const records = await fetchRequestedDeletion(env, sessionId);
  if (!records.success) {
    logger.warn`削除を頼まれた記録の取得に失敗（1分ごとの処理が続ける）: ${sessionId} ${records.error}`;
    return { status: 'continuing' };
  }
  const record = records.data[0];
  return isNil(record)
    ? { status: 'notRequested' }
    : deleteRequested(env, record, createBudget(FIXED_REQUESTS), now);
};

/**
 * 頼まれてすぐに始めた処理で終わらなかった分と、始められなかった分を続ける。
 * usedRequests は、同じ回のほかの処理が先に使ったサブリクエストの数
 */
export const runRequestedDeletions = async (
  env: DiscordBotEnv,
  usedRequests: number,
  now: Date = new Date(),
): Promise<void> => {
  const records = await fetchRequestedDeletions(
    env,
    fromEpochMs(now.getTime() - PICK_UP_DELAY_MS),
    MAX_REQUESTED_PER_RUN,
  );
  if (!records.success) {
    logger.error`削除を頼まれた記録の取得に失敗: ${records.error}`;
    return;
  }
  if (isEmpty(records.data)) return;
  const budget = createBudget(FIXED_REQUESTS + usedRequests);
  for (const record of records.data) {
    const outcome = await deleteRequested(env, record, budget, now);
    logger.info`頼まれた削除: ${record.session_id} ${outcome.status}`;
  }
};

export type { RequestedDeletionOutcome };
