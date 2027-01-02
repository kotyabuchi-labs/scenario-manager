import { isEmpty, isNil, uniq } from 'ramda';

import { MINUTE_MS } from '../notifications/constants';
import { createBudget } from './budget';
import { CLOSED_PHASES } from './constants';
import {
  cleanStaleCreation,
  deleteSessionChannels,
  scheduleDeletion,
} from './deletion';
import {
  fetchChannelSessions,
  fetchConfirmedMembersOf,
  fetchReadyRecords,
  fetchScheduleStartsOf,
  fetchStaleCreations,
  touchRecords,
} from './maintenanceRepository';
import { resolveMembership } from './members';
import { revokeDepartedMembers, syncSessionChannels } from './permissionSync';
import { fetchDiscordIds } from './repository';
import { parseChannelState } from './schema';

import { fromEpochMs, parseTimestamp } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';
import { ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';
import type { Budget, RecordOutcome } from './budget';
import type {
  ChannelRecordRow,
  ChannelSessionRow,
  ChannelState,
  ChannelUserRow,
  SessionParticipantRow,
} from './types';

const logger = getAppLogger(['app', 'discord-bot']);

/** 1回で見る作成済みの記録の数（同期が古い順） */
const MAX_RECORDS_PER_RUN = 20;
/** 1回で片付ける作成途中の記録の数 */
const MAX_STALE_PER_RUN = 3;
/**
 * 作成中のまま、これより古い記録は打ち切られたものとみなす。
 * 作成ロックの取り直し（10分）と合わせ、カテゴリまで作った記録はここで片付けてから作り直せるようにする
 */
const STALE_CREATION_MS = 10 * MINUTE_MS;

/** 実行結果の集計（ログ・テスト用） */
type MaintenanceSummary = {
  synced: number;
  deletionScheduled: number;
  deleted: number;
  cleaned: number;
  deferred: number;
  failed: number;
};

type MaintenanceData = {
  sessions: ChannelSessionRow[];
  members: SessionParticipantRow[];
  users: ChannelUserRow[];
  scheduleStarts: Map<string, Date[]>;
};

/** 同期・削除の材料をまとめて取得する */
const loadData = async (
  env: DiscordBotEnv,
  sessionIds: string[],
): Promise<Result<MaintenanceData>> => {
  const [sessions, members, scheduleStarts] = await Promise.all([
    fetchChannelSessions(env, sessionIds),
    fetchConfirmedMembersOf(env, sessionIds),
    fetchScheduleStartsOf(env, sessionIds),
  ]);
  if (!sessions.success) return sessions;
  if (!members.success) return members;
  if (!scheduleStarts.success) return scheduleStarts;
  const userIds = uniq([
    ...members.data.map((m) => m.user_id),
    ...sessions.data.flatMap(({ manager_ids }) => manager_ids),
  ]);
  const users = isEmpty(userIds)
    ? ok<ChannelUserRow[]>([])
    : await fetchDiscordIds(env, userIds);
  if (!users.success) return users;
  return ok({
    sessions: sessions.data,
    members: members.data,
    users: users.data,
    scheduleStarts: scheduleStarts.data,
  });
};

/** 終了・中止したセッションの削除を進める（告知 → 猶予 → 削除） */
const processClosedRecord = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  session: ChannelSessionRow,
  state: ChannelState,
  budget: Budget,
  now: Date,
): Promise<RecordOutcome> => {
  if (isNil(record.delete_after)) {
    return scheduleDeletion(env, record, session, state, budget, now);
  }
  return parseTimestamp(record.delete_after) <= now
    ? deleteSessionChannels(env, record, state, budget, now)
    : 'unchanged';
};

/** 作成済みの記録1件を処理する */
const processRecord = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  data: MaintenanceData,
  budget: Budget,
  now: Date,
): Promise<RecordOutcome> => {
  const state = parseChannelState(record, data.users);
  if (isNil(state)) {
    logger.error`チャンネル記録の形が不正です: ${record.session_id}`;
    return 'failed';
  }
  const session = data.sessions.find(
    (s) => s.game_session_id === record.session_id,
  );
  // セッション削除時は記録も消える（外部キーの cascade）。取得の合間に消えた場合だけここに来る
  if (isNil(session)) return 'unchanged';

  const membership = resolveMembership(
    session,
    data.members.filter((m) => m.session_id === record.session_id),
    data.users,
    state.synced.slots,
  );
  if (!CLOSED_PHASES.includes(session.session_phase)) {
    return syncSessionChannels(
      env,
      {
        record,
        state,
        membership,
        sessionName: session.session_name,
        scheduleStarts:
          session.schedule_phase === 'CONFIRMED'
            ? (data.scheduleStarts.get(record.session_id) ?? [])
            : [],
      },
      budget,
      now,
    );
  }
  const revocation = await revokeDepartedMembers(
    env,
    { record, state, membership },
    budget,
    now,
  );
  const closing = await processClosedRecord(
    env,
    record,
    session,
    revocation.state,
    budget,
    now,
  );
  // 権限を外せなかったことはログに残る。集計には、そのあとに進めた削除の結果を優先する
  return closing === 'unchanged' ? revocation.outcome : closing;
};

/** 作成済みの記録を順に処理する。変化なし・失敗の記録は同期時刻を進めて他を先に回す */
const processReadyRecords = async (
  env: DiscordBotEnv,
  records: ChannelRecordRow[],
  budget: Budget,
  summary: MaintenanceSummary,
  now: Date,
): Promise<void> => {
  const data = await loadData(
    env,
    records.map((r) => r.session_id),
  );
  if (!data.success) {
    logger.error`チャンネル同期の材料の取得に失敗: ${data.error}`;
    return;
  }
  const touched: string[] = [];
  for (const record of records) {
    const outcome = await processRecord(env, record, data.data, budget, now);
    if (outcome === 'unchanged') {
      touched.push(record.session_id);
      continue;
    }
    summary[outcome] += 1;
    if (outcome === 'failed') touched.push(record.session_id);
  }
  if (isEmpty(touched)) return;
  const result = await touchRecords(env, touched, now);
  if (!result.success) logger.warn`同期時刻の更新に失敗: ${result.error}`;
};

/**
 * セッション用チャンネルの定期メンテナンス。
 * - 作成途中で打ち切られたカテゴリを片付ける（件数が少ないので先に処理する）
 * - 参加確定・GM 変更に合わせて閲覧権限を付け外しし、日程確定でカテゴリ名を変える
 * - 終了・中止したあとは、いなくなった人（退会した人など）の権限だけを外す
 * - 終了・中止したら削除予定を告知し、告知できた時点から7日後にカテゴリごと削除する（告知できるまで削除予定を入れない）
 * 予算に収まらなかった分は次回に回す
 */
export const runChannelMaintenance = async (
  env: DiscordBotEnv,
  now: Date = new Date(),
): Promise<MaintenanceSummary> => {
  const summary: MaintenanceSummary = {
    synced: 0,
    deletionScheduled: 0,
    deleted: 0,
    cleaned: 0,
    deferred: 0,
    failed: 0,
  };
  const budget = createBudget();
  const staleBefore = fromEpochMs(now.getTime() - STALE_CREATION_MS);
  const [records, stale] = await Promise.all([
    fetchReadyRecords(env, MAX_RECORDS_PER_RUN),
    fetchStaleCreations(env, staleBefore, MAX_STALE_PER_RUN),
  ]);

  if (stale.success) {
    for (const record of stale.data) {
      if (await cleanStaleCreation(env, record, staleBefore, budget)) {
        summary.cleaned += 1;
      }
    }
  } else {
    logger.error`作成途中の記録の取得に失敗: ${stale.error}`;
  }

  if (!records.success) {
    logger.error`チャンネル記録の取得に失敗: ${records.error}`;
  } else if (!isEmpty(records.data)) {
    await processReadyRecords(env, records.data, budget, summary, now);
  }
  return summary;
};

export type { MaintenanceSummary };
