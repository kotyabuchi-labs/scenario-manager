import { isEmpty, splitEvery, takeWhile, uniq } from 'ramda';

import {
  CHANNEL_MESSAGE_REQUEST_COST,
  DM_REQUEST_COST,
  isRateLimited,
  isRetryableError,
  sendChannelMessage,
  sendDirectMessage,
} from '../discordApi';
import { buildPushReminder } from '../push/reminderMessage';
import { enqueueReminders } from '../push/repository';
import { DAY_MS, NEW_SCENARIO_WINDOW_MS } from './constants';
import {
  isReminderTime,
  planNewScenarioNotifications,
  planReminderDms,
  planScheduleReminders,
  planUpcomingSessionReminders,
} from './plan';
import {
  claimNotifications,
  fetchAdjustingSessions,
  fetchAvailabilities,
  fetchConfirmedParticipants,
  fetchNotifyGuilds,
  fetchRecentScenarios,
  fetchSentKeys,
  fetchSessionsByIds,
  fetchUpcomingScheduleBlocks,
  fetchUsersByIds,
  recordDelivered,
  releaseNotifications,
} from './repository';

import { fromEpochMs } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';
import { ok } from '@/types/result';

import type { DiscordBotEnv } from '../env';
import type {
  AvailabilityRow,
  NotificationJob,
  ParticipantRow,
  Reminder,
  SessionRow,
  UserRow,
} from './types';

const logger = getAppLogger(['app', 'discord-bot']);

/**
 * 1回の Cron で使う Discord API 呼び出しの上限。
 * Workers 無料プランのサブリクエスト上限（50/回）から DB 呼び出し（最大15回）と余裕を引いた値。
 * 送りきれなかった通知は次回の Cron で送る。
 */
export const MAX_DISCORD_REQUESTS = 32;
/** 送信済み確認1回あたりのキー数（GET の URL 長を抑える） */
const SENT_KEY_CHUNK_SIZE = 40;
/** 送信済み確認の最大回数（サブリクエスト上限を守る） */
const MAX_SENT_KEY_CHUNKS = 3;

/** 実行結果の集計（ログ・テスト用） */
type NotificationRunSummary = {
  planned: number;
  delivered: number;
  failed: number;
  deferred: number;
};

const EMPTY_SUMMARY: NotificationRunSummary = {
  planned: 0,
  delivered: 0,
  failed: 0,
  deferred: 0,
};

/**
 * 通知対象を集めて、Discord に送る候補とリマインダーを作る。時間に敏感な個人宛て（開始直前 → リマインド → 前日）を先に並べる。
 * 取得に失敗した種類の通知は今回は作らず、次回に回す。
 */
const collectJobs = async (
  env: DiscordBotEnv,
  now: Date,
): Promise<{ jobs: NotificationJob[]; reminders: Reminder[] }> => {
  const [guilds, scenarios, blocks, adjusting] = await Promise.all([
    fetchNotifyGuilds(env),
    fetchRecentScenarios(
      env,
      fromEpochMs(now.getTime() - NEW_SCENARIO_WINDOW_MS),
    ),
    fetchUpcomingScheduleBlocks(env, now, fromEpochMs(now.getTime() + DAY_MS)),
    // リマインドにしか使わないので、送る時間帯だけ取得する
    isReminderTime(now) ? fetchAdjustingSessions(env) : ok<SessionRow[]>([]),
  ]);
  for (const result of [guilds, scenarios, blocks, adjusting]) {
    if (!result.success) logger.error`通知対象の取得に失敗: ${result.error}`;
  }
  const blockRows = blocks.success ? blocks.data : [];
  const adjustingRows = adjusting.success ? adjusting.data : [];

  // 空配列での検索は DB を呼ばずに空とする（サブリクエスト節約）
  const upcomingIds = uniq(blockRows.map((b) => b.session_id));
  const upcomingSessions = isEmpty(upcomingIds)
    ? ok<SessionRow[]>([])
    : await fetchSessionsByIds(env, upcomingIds);
  const sessions = [
    ...(upcomingSessions.success ? upcomingSessions.data : []),
    ...adjustingRows,
  ];
  const sessionIds = uniq(sessions.map((s) => s.game_session_id));
  const adjustingIds = adjustingRows.map((s) => s.game_session_id);
  const [participants, availabilities] = await Promise.all([
    isEmpty(sessionIds)
      ? ok<ParticipantRow[]>([])
      : fetchConfirmedParticipants(env, sessionIds),
    isEmpty(adjustingIds)
      ? ok<AvailabilityRow[]>([])
      : fetchAvailabilities(env, adjustingIds),
  ]);
  const participantRows = participants.success ? participants.data : [];
  const userIds = uniq([
    ...participantRows.map((p) => p.user_id),
    ...sessions.flatMap(({ manager_ids }) => manager_ids),
  ]);
  const users = isEmpty(userIds)
    ? ok<UserRow[]>([])
    : await fetchUsersByIds(env, userIds);

  const scenarioJobs =
    guilds.success && scenarios.success
      ? planNewScenarioNotifications({
          scenarios: scenarios.data,
          guilds: guilds.data,
          appBaseUrl: env.APP_BASE_URL,
        })
      : [];
  if (!participants.success) {
    // 宛先と参加状況を確認できないため、個人宛ては今回送らない
    logger.error`参加者の取得に失敗したため個人宛て通知を見送ります: ${participants.error}`;
    return { jobs: scenarioJobs, reminders: [] };
  }

  const upcoming = planUpcomingSessionReminders({
    now,
    blocks: blockRows,
    sessions,
    participants: participantRows,
  });
  if (!availabilities.success) {
    logger.error`提出状況の取得に失敗したためリマインドを見送ります: ${availabilities.error}`;
  }
  const scheduleReminders = availabilities.success
    ? planScheduleReminders({
        now,
        sessions: adjustingRows,
        participants: participantRows,
        availabilities: availabilities.data,
      })
    : [];
  const isHourBefore = ({ kind }: Reminder) => kind === 'SESSION_HOUR_BEFORE';
  const reminders = [
    ...upcoming.filter(isHourBefore),
    ...scheduleReminders,
    ...upcoming.filter((reminder) => !isHourBefore(reminder)),
  ];
  if (!users.success) {
    // DM を受け取る設定かを確認できないため、DM は今回送らない
    logger.error`利用者の取得に失敗したため DM を見送ります: ${users.error}`;
    return { jobs: scenarioJobs, reminders };
  }
  const dmJobs = planReminderDms({
    reminders,
    users: users.data,
    appBaseUrl: env.APP_BASE_URL,
  });
  return { jobs: [...dmJobs, ...scenarioJobs], reminders };
};

/** リマインダーを、プッシュ通知でも送る予定に足す。足せなくても DM は送り、次の回でもう一度足す */
const enqueuePushReminders = async (
  env: DiscordBotEnv,
  reminders: Reminder[],
  now: Date,
): Promise<void> => {
  if (isEmpty(reminders)) return;
  const enqueued = await enqueueReminders(
    env,
    reminders.map((reminder) => buildPushReminder(reminder, now)),
  );
  if (!enqueued.success) {
    logger.error`プッシュ通知で送るリマインダーの記録に失敗（次の回でやり直す）: ${enqueued.error}`;
  }
};

/**
 * 送信済みを除いた候補を返す。確認できない分は送らない（二重送信防止）。
 * 確認できたキーの範囲を超える候補は次回に回す。
 */
const filterUnsent = async (
  env: DiscordBotEnv,
  jobs: NotificationJob[],
): Promise<{ pending: NotificationJob[]; alreadySent: number }> => {
  const chunks = splitEvery(SENT_KEY_CHUNK_SIZE, jobs).slice(
    0,
    MAX_SENT_KEY_CHUNKS,
  );
  const pending: NotificationJob[] = [];
  let alreadySent = 0;
  for (const chunk of chunks) {
    const sent = await fetchSentKeys(
      env,
      chunk.map((job) => job.key),
    );
    if (!sent.success) {
      logger.error`送信済み通知の取得に失敗: ${sent.error}`;
      break;
    }
    const unsent = chunk.filter((job) => !sent.data.has(job.key));
    alreadySent += chunk.length - unsent.length;
    pending.push(...unsent);
  }
  return { pending, alreadySent };
};

const costOf = (job: NotificationJob) =>
  job.target.kind === 'dm' ? DM_REQUEST_COST : CHANNEL_MESSAGE_REQUEST_COST;

/** Discord API の呼び出し上限に収まる分だけを、先頭から取り出す */
const takeWithinBudget = (jobs: NotificationJob[]): NotificationJob[] => {
  let used = 0;
  return takeWhile((job) => {
    used += costOf(job);
    return used <= MAX_DISCORD_REQUESTS;
  }, jobs);
};

/** 送信の結果ごとの件数 */
type DeliveryCounts = Pick<NotificationRunSummary, 'delivered' | 'failed'>;

/**
 * 上限まで送信し、結果を記録する。二重に送らないよう、送る前に記録してから送る。
 * 一時的な失敗は記録を消して次回に再送し、DM 拒否などの恒久的な失敗は記録を残して再送しない。
 */
const deliverJobs = async (
  env: DiscordBotEnv,
  jobs: NotificationJob[],
): Promise<DeliveryCounts> => {
  const batch = takeWithinBudget(jobs);
  if (isEmpty(batch)) return { delivered: 0, failed: 0 };
  const claimed = await claimNotifications(
    env,
    batch.map((job) => job.key),
  );
  if (!claimed.success) {
    logger.error`送る通知の記録に失敗したため送信を見送ります: ${claimed.error}`;
    return { delivered: 0, failed: 0 };
  }

  const unsent = new Set(claimed.data);
  const delivered: string[] = [];
  let failed = 0;
  try {
    for (const job of batch) {
      if (!claimed.data.has(job.key)) continue;
      // 送信を始めたら、届いていないと確認できるまで記録を残す
      unsent.delete(job.key);
      const result = await (job.target.kind === 'dm'
        ? sendDirectMessage(env, job.target.discordUserId, job.message)
        : sendChannelMessage(env, job.target.channelId, job.message));
      if (result.success) {
        delivered.push(job.key);
        continue;
      }
      if (isRetryableError(result.error)) {
        logger.warn`通知の送信に一時失敗（次回再送）: ${job.key} ${result.error}`;
        unsent.add(job.key);
        if (isRateLimited(result.error)) break;
        continue;
      }
      logger.warn`通知の送信に失敗（再送しない）: ${job.key} ${result.error}`;
      failed += 1;
    }
  } finally {
    if (!isEmpty(delivered)) {
      const saved = await recordDelivered(env, delivered);
      if (!saved.success) logger.error`通知記録の保存に失敗: ${saved.error}`;
    }
    if (unsent.size > 0) {
      const released = await releaseNotifications(env, [...unsent]);
      if (!released.success) {
        logger.error`送らなかった通知の記録の消去に失敗: ${released.error}`;
      }
    }
  }
  return { delivered: delivered.length, failed };
};

/**
 * Cron から呼ばれる通知処理。対象を集めて未送信のものを上限まで送り、結果を記録する。
 */
export const runNotifications = async (
  env: DiscordBotEnv,
  now: Date = new Date(),
): Promise<NotificationRunSummary> => {
  const { jobs, reminders } = await collectJobs(env, now);
  await enqueuePushReminders(env, reminders, now);
  if (isEmpty(jobs)) return EMPTY_SUMMARY;
  const { pending, alreadySent } = await filterUnsent(env, jobs);
  const { delivered, failed } = await deliverJobs(env, pending);
  return {
    planned: jobs.length - alreadySent,
    delivered,
    failed,
    deferred: jobs.length - alreadySent - delivered - failed,
  };
};
