import { isEmpty, isNil, splitEvery, uniq } from 'ramda';

import {
  CHANNEL_MESSAGE_REQUEST_COST,
  DM_REQUEST_COST,
  isRateLimited,
  isRetryableError,
  sendChannelMessage,
  sendDirectMessage,
} from '../discordApi';
import { DAY_MS, NEW_SCENARIO_WINDOW_MS } from './constants';
import {
  planNewScenarioNotifications,
  planScheduleReminders,
  planUpcomingSessionNotifications,
} from './plan';
import {
  fetchAdjustingSessions,
  fetchAvailabilities,
  fetchConfirmedParticipants,
  fetchNotifyGuilds,
  fetchRecentScenarios,
  fetchSentKeys,
  fetchSessionsByIds,
  fetchUpcomingScheduleBlocks,
  fetchUsersByIds,
  recordNotifications,
} from './repository';

import { getAppLogger } from '@/lib/logger';
import { ok } from '@/types/result';

import type { DiscordBotEnv } from '../env';
import type {
  AvailabilityRow,
  NotificationJob,
  NotificationLogEntry,
  ParticipantRow,
  SessionRow,
  UserRow,
} from './types';

const logger = getAppLogger(['app', 'discord-bot']);

/**
 * 1回の Cron で使う Discord API 呼び出しの上限。
 * Workers 無料プランのサブリクエスト上限（50/回）から DB 呼び出し（最大12回）と余裕を引いた値。
 * 送りきれなかった通知は次回の Cron で送る。
 */
export const MAX_DISCORD_REQUESTS = 34;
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
 * 通知対象を集めて送信候補を作る。時間に敏感な個人宛て（開始直前 → リマインド → 前日）を先に並べる。
 * 取得に失敗した種類の通知は今回は作らず、次回に回す。
 */
const collectJobs = async (
  env: DiscordBotEnv,
  now: Date,
): Promise<NotificationJob[]> => {
  const [guilds, scenarios, blocks, adjusting] = await Promise.all([
    fetchNotifyGuilds(env),
    fetchRecentScenarios(env, new Date(now.getTime() - NEW_SCENARIO_WINDOW_MS)),
    fetchUpcomingScheduleBlocks(env, now, new Date(now.getTime() + DAY_MS)),
    fetchAdjustingSessions(env),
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
    ...sessions.flatMap((s) => (isNil(s.keeper_id) ? [] : [s.keeper_id])),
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
  if (!participants.success || !availabilities.success || !users.success) {
    // 参加者や提出状況が欠けると誤ったリマインドを送るため、個人宛ては今回送らない
    logger.error`参加者情報の取得に失敗したため個人宛て通知を見送ります`;
    return scenarioJobs;
  }

  const upcoming = planUpcomingSessionNotifications({
    now,
    blocks: blockRows,
    sessions,
    participants: participantRows,
    users: users.data,
    appBaseUrl: env.APP_BASE_URL,
  });
  const reminders = planScheduleReminders({
    now,
    sessions: adjustingRows,
    participants: participantRows,
    availabilities: availabilities.data,
    users: users.data,
    appBaseUrl: env.APP_BASE_URL,
  });
  const isHourJob = (job: NotificationJob) => job.key.includes(':hour:');
  return [
    ...upcoming.filter(isHourJob),
    ...reminders,
    ...upcoming.filter((job) => !isHourJob(job)),
    ...scenarioJobs,
  ];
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

/**
 * 上限まで送信し、結果を記録する。
 * 一時的な失敗は記録せず次回に再送し、DM 拒否などの恒久的な失敗は記録して再送しない。
 */
const deliverJobs = async (
  env: DiscordBotEnv,
  jobs: NotificationJob[],
): Promise<NotificationLogEntry[]> => {
  const entries: NotificationLogEntry[] = [];
  let used = 0;
  try {
    for (const job of jobs) {
      const cost = costOf(job);
      if (used + cost > MAX_DISCORD_REQUESTS) break;
      used += cost;
      const result = await (job.target.kind === 'dm'
        ? sendDirectMessage(env, job.target.discordUserId, job.message)
        : sendChannelMessage(env, job.target.channelId, job.message));
      if (result.success) {
        entries.push({ notification_key: job.key, is_delivered: true });
        continue;
      }
      if (isRetryableError(result.error)) {
        logger.warn`通知の送信に一時失敗（次回再送）: ${job.key} ${result.error}`;
        if (isRateLimited(result.error)) break;
        continue;
      }
      logger.warn`通知の送信に失敗（再送しない）: ${job.key} ${result.error}`;
      entries.push({ notification_key: job.key, is_delivered: false });
    }
  } finally {
    // 途中で例外が起きても、送った分は記録して二重送信を防ぐ
    if (!isEmpty(entries)) {
      const saved = await recordNotifications(env, entries);
      if (!saved.success) logger.error`通知記録の保存に失敗: ${saved.error}`;
    }
  }
  return entries;
};

/**
 * Cron から呼ばれる通知処理。対象を集めて未送信のものを上限まで送り、結果を記録する。
 */
export const runNotifications = async (
  env: DiscordBotEnv,
  now: Date = new Date(),
): Promise<NotificationRunSummary> => {
  const jobs = await collectJobs(env, now);
  if (isEmpty(jobs)) return EMPTY_SUMMARY;
  const { pending, alreadySent } = await filterUnsent(env, jobs);
  const entries = await deliverJobs(env, pending);
  const delivered = entries.filter((entry) => entry.is_delivered).length;
  const failed = entries.length - delivered;
  return {
    planned: jobs.length - alreadySent,
    delivered,
    failed,
    deferred: jobs.length - alreadySent - delivered - failed,
  };
};
