import { isEmpty, isNil, uniq } from 'ramda';

import {
  deleteChannel,
  fetchUserVoiceChannelId,
  isNotFound,
  listGuildChannels,
  sendChannelMessage,
  snowflakeToDate,
} from '../discordApi';
import { DAY_MS, HOUR_MS } from '../notifications/constants';
import { toJstDisplay, toJstHour } from '../notifications/format';
import { noteFailure, spend } from './budget';
import {
  deleteReadyRecord,
  deleteStaleCreation,
  updateRecord,
} from './maintenanceRepository';
import { fetchRemainingChannelIds } from './remainingChannels';

import { fromEpochMs, parseTimestamp } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';

import type { DiscordBotEnv } from '../env';
import type { Budget, RecordOutcome } from './budget';
import type {
  ChannelRecordRow,
  ChannelSessionRow,
  ChannelState,
  StoredChannel,
  SyncState,
} from './types';

const logger = getAppLogger(['app', 'discord-bot']);

/** 終了・中止からチャンネル削除までの猶予 */
export const DELETE_GRACE_MS = 7 * DAY_MS;
/** 削除する時間帯（日本時間）。遊んでいる最中に消さないよう早朝に限る */
const DELETION_START_HOUR_JST = 4;
const DELETION_END_HOUR_JST = 6;
/** この時間内に投稿があったチャンネルは使用中とみなし、削除を延ばす */
const RECENT_ACTIVITY_MS = HOUR_MS;
/** ボイス在室を確かめる人数の上限（1人1回の呼び出しを予算内に収める） */
const MAX_VOICE_CHECKS = 15;

/** 削除してよい時間帯か（日本時間 4:00〜5:59） */
const isDeletionWindow = (now: Date): boolean => {
  const hour = toJstHour(now);
  return hour >= DELETION_START_HOUR_JST && hour < DELETION_END_HOUR_JST;
};

/** お知らせを書くチャンネル。PL 全員が見られる最初のテキストチャンネル、無ければ最初のテキストチャンネル */
export const findNoticeChannel = <
  T extends Pick<StoredChannel, 'kind' | 'player_access' | 'target'>,
>(
  channels: T[],
): T | undefined => {
  const texts = channels.filter(({ kind }) => kind === 'text');
  return (
    texts.find(
      ({ player_access, target }) =>
        target === 'all' && player_access !== 'hidden',
    ) ?? texts[0]
  );
};

/**
 * Discord で手で消されたチャンネルを記録から外す。1つも残っていなければ、記録ごと消す。
 * 残っていれば、次の定期処理が、残ったテキストチャンネルにお知らせを書く
 */
const dropMissingChannels = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  { channels, synced }: ChannelState,
  budget: Budget,
  now: Date,
): Promise<RecordOutcome> => {
  if (!spend(budget, 2)) return 'deferred';
  const categoryIds = isNil(record.category_id) ? [] : [record.category_id];
  const remainingIds = await fetchRemainingChannelIds(env, record.guild_id, [
    ...channels.map(({ channel_id }) => channel_id),
    ...categoryIds,
  ]);
  if (!remainingIds.success) {
    noteFailure(budget, remainingIds.error);
    return 'failed';
  }
  if (!isEmpty(remainingIds.data)) {
    const remaining = channels.filter(({ channel_id }) =>
      remainingIds.data.includes(channel_id),
    );
    if (remaining.length === channels.length) return 'unchanged';
    const saved = await updateRecord(
      env,
      record,
      { state: { channels: remaining, synced } },
      now,
    );
    return saved.success ? 'deferred' : 'failed';
  }
  const removed = await deleteReadyRecord(env, record);
  return removed.success ? 'deleted' : 'failed';
};

/**
 * 終了・中止したセッションに削除予定を知らせ、知らせられたときだけ削除日時を記録する。
 * 予告なしに消さないため、予告先が無い・投稿に失敗したときは削除予定を入れない。
 * 失敗したら次の定期処理で投稿からやり直し、投稿できた時点から改めて7日を数える
 */
export const scheduleDeletion = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  session: ChannelSessionRow,
  state: ChannelState,
  budget: Budget,
  now: Date,
): Promise<RecordOutcome> => {
  const noticeChannel = findNoticeChannel(state.channels);
  if (isNil(noticeChannel)) {
    logger.info`予告先のテキストチャンネルが無いため削除予定を入れない: ${record.session_id}`;
    return dropMissingChannels(env, record, state, budget, now);
  }
  if (!spend(budget, 2)) return 'deferred';
  const deleteAfter = fromEpochMs(now.getTime() + DELETE_GRACE_MS);
  const ended = session.session_phase === 'CANCELLED' ? '中止' : '終了';
  const sent = await sendChannelMessage(env, noticeChannel.channel_id, {
    content: `このセッションは${ended}しました。このカテゴリのチャンネルは ${toJstDisplay(deleteAfter)} 以降の早朝（4〜6時）に自動で削除されます。直前1時間に投稿があるときやボイスチャンネルに人がいるときは延期します。残したいログや画像は早めに保存してください。`,
  });
  if (!sent.success) {
    noteFailure(budget, sent.error);
    logger.warn`削除予定の告知に失敗したため削除予定を入れない: ${record.session_id} ${sent.error}`;
    return isNotFound(sent.error)
      ? dropMissingChannels(env, record, state, budget, now)
      : 'failed';
  }
  const saved = await updateRecord(env, record, { deleteAfter }, now);
  if (!saved.success) {
    logger.error`削除予定の記録に失敗: ${record.session_id} ${saved.error}`;
    return 'failed';
  }
  return 'deletionScheduled';
};

type ActivityCheck = 'idle' | 'active' | 'unknown';

/** ボイス在室を確かめる人（参加者のみ。非公開カテゴリなので他の人は通常入れない） */
const voiceCheckTargets = (channels: StoredChannel[]): string[] =>
  uniq(
    channels
      .filter((c) => c.kind === 'voice')
      .flatMap((c) => c.granted.map((grant) => grant.discord_user_id)),
  ).slice(0, MAX_VOICE_CHECKS);

/**
 * チャンネルが使われているかを確かめる。
 * - 直近1時間に投稿があるテキストチャンネル（チャンネル一覧1回で全件の最終投稿を見る）
 * - このカテゴリのボイスチャンネルにいる参加者（1人1回）
 * Bot は常時接続しないため「入力中」は検知できず、最終投稿時刻で代える
 */
const checkActivity = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  channels: StoredChannel[],
  voiceTargets: string[],
  budget: Budget,
  now: Date,
): Promise<ActivityCheck> => {
  const listed = await listGuildChannels(env, record.guild_id);
  if (!listed.success) {
    noteFailure(budget, listed.error);
    // サーバーごと無い（Bot が外された）なら使用中の人もいない
    return isNotFound(listed.error) ? 'idle' : 'unknown';
  }
  const ids = channels.map((c) => c.channel_id);
  const recentSince = now.getTime() - RECENT_ACTIVITY_MS;
  const hasRecentMessage = listed.data.some(
    (c) =>
      ids.includes(c.id) &&
      !isNil(c.lastMessageId) &&
      snowflakeToDate(c.lastMessageId).getTime() >= recentSince,
  );
  if (hasRecentMessage) return 'active';

  const voiceIds = channels
    .filter((c) => c.kind === 'voice')
    .map((c) => c.channel_id);
  for (const discordUserId of voiceTargets) {
    const voice = await fetchUserVoiceChannelId(
      env,
      record.guild_id,
      discordUserId,
    );
    if (!voice.success) {
      noteFailure(budget, voice.error);
      return 'unknown';
    }
    if (!isNil(voice.data) && voiceIds.includes(voice.data)) return 'active';
  }
  return 'idle';
};

/** 消した結果 */
type DeletionProgress = {
  /** まだ残っている子チャンネル */
  remaining: StoredChannel[];
  /** カテゴリまですべて消せたか */
  isAllDeleted: boolean;
  /** 消そうとして失敗した理由 */
  failures: Error[];
  /** 予算が足りず、消そうとしていないものがあるか */
  hasUntried: boolean;
};

/** Bot が作った子チャンネル → カテゴリの順に、予算の続く限り消す */
export const deleteCreatedChannels = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  channels: StoredChannel[],
  budget: Budget,
): Promise<DeletionProgress> => {
  const failures: Error[] = [];
  let hasUntried = false;
  /** 消せたら true。予算が足りなければ何もしない */
  const tryDelete = async (channelId: string): Promise<boolean> => {
    if (!spend(budget, 1)) {
      hasUntried = true;
      return false;
    }
    const deleted = await deleteChannel(env, channelId);
    if (deleted.success) return true;
    failures.push(deleted.error);
    noteFailure(budget, deleted.error);
    logger.warn`チャンネルを削除できません: ${record.session_id} ${channelId} ${deleted.error}`;
    return false;
  };
  const remaining: StoredChannel[] = [];
  for (const channel of channels) {
    if (!(await tryDelete(channel.channel_id))) remaining.push(channel);
  }
  // 子チャンネルが残っているうちにカテゴリを消すと、残りがカテゴリ外に散らばるため後回しにする
  const isAllDeleted =
    isEmpty(remaining) &&
    (isNil(record.category_id) || (await tryDelete(record.category_id)));
  return { remaining, isAllDeleted, failures, hasUntried };
};

/**
 * 消した結果を記録できたら true。すべて消えたら記録ごと消し、
 * 残りがあれば、消せたチャンネルを記録から外して、次回は残りだけをやり直す
 */
export const saveDeletionProgress = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  result: {
    progress: DeletionProgress;
    synced: SyncState;
    /** 頼まれた削除をあきらめるか */
    isStopped: boolean;
  },
  now: Date,
): Promise<boolean> => {
  const { progress, synced, isStopped } = result;
  const saved = progress.isAllDeleted
    ? await deleteReadyRecord(env, record)
    : await updateRecord(
        env,
        record,
        {
          state: { channels: progress.remaining, synced },
          ...(isStopped ? { isDeletionStopped: true } : {}),
        },
        now,
      );
  if (!saved.success) {
    logger.error`削除の結果の記録に失敗: ${record.session_id} ${saved.error}`;
  }
  return saved.success;
};

/**
 * 子チャンネル → カテゴリの順に削除し、すべて消えたら記録も消す。
 * 早朝の時間帯だけ削除し、使われていれば次回以降に延ばす。
 * 予算に収まらない分は、残ったチャンネルだけを記録して次回に続きを消す
 */
export const deleteSessionChannels = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  { channels, synced }: ChannelState,
  budget: Budget,
  now: Date,
): Promise<RecordOutcome> => {
  if (!isDeletionWindow(now)) return 'unchanged';
  const voiceTargets = voiceCheckTargets(channels);
  // 使用状況の確認（一覧の取得を含む）と、最後の記録の更新
  const fixedCost = 1 + voiceTargets.length + 1;
  // 1つも消せないなら、確認だけに予算を使わない
  if (fixedCost + 1 > budget.remaining || !spend(budget, fixedCost)) {
    return 'deferred';
  }
  const activity = await checkActivity(
    env,
    record,
    channels,
    voiceTargets,
    budget,
    now,
  );
  // 使用中・確認できない場合は延期する（次の定期処理でもう一度確かめる。失敗ではない）
  if (activity === 'active') {
    logger.info`使用中のためチャンネルの削除を延期: ${record.session_id}`;
    return 'unchanged';
  }
  if (activity === 'unknown') {
    logger.warn`使用状況を確認できないため削除を延期: ${record.session_id}`;
    return 'unchanged';
  }

  const progress = await deleteCreatedChannels(env, record, channels, budget);
  const saved = await saveDeletionProgress(
    env,
    record,
    { progress, synced, isStopped: false },
    now,
  );
  if (!saved) return 'failed';
  if (progress.isAllDeleted) return 'deleted';
  return isEmpty(progress.failures) ? 'deferred' : 'failed';
};

/** 作成の記録から、カテゴリが作られるまでにかかりうる時間 */
const CATEGORY_CREATION_WINDOW_MS = 2 * 60 * 1000;

/**
 * 作れたか分からないまま名前だけを記録したカテゴリを探す。
 * 名前が同じでも、中身のあるものと、作成の記録と時刻が離れたものは、別のカテゴリとして扱う
 */
const findUnconfirmedCategory = (
  record: ChannelRecordRow,
  guildChannels: { id: string; name: string; parentId: string | null }[],
): string | null => {
  const startedAt = parseTimestamp(record.created_at).getTime();
  const found = guildChannels.find(
    ({ id, name }) =>
      name === record.category_name &&
      Math.abs(snowflakeToDate(id).getTime() - startedAt) <=
        CATEGORY_CREATION_WINDOW_MS &&
      !guildChannels.some(({ parentId }) => parentId === id),
  );
  return found?.id ?? null;
};

/**
 * 作成処理が途中で打ち切られて残ったカテゴリと子チャンネルを片付け、記録を消す。
 * 片付けられたら true
 */
export const cleanStaleCreation = async (
  env: DiscordBotEnv,
  record: ChannelRecordRow,
  staleBefore: Date,
  budget: Budget,
): Promise<boolean> => {
  if (isNil(record.category_id) && isNil(record.category_name)) {
    if (!spend(budget, 1)) return false;
  } else {
    if (!spend(budget, 1)) return false;
    const listed = await listGuildChannels(env, record.guild_id);
    if (!listed.success) {
      noteFailure(budget, listed.error);
      // Bot がサーバーから外されている場合は片付けようがないので記録だけ消す
      if (!isNotFound(listed.error)) return false;
    }
    const guildChannels = listed.success ? listed.data : [];
    const categoryId =
      record.category_id ?? findUnconfirmedCategory(record, guildChannels);
    const targets =
      listed.success && !isNil(categoryId)
        ? [
            ...guildChannels
              .filter((c) => c.parentId === categoryId)
              .map((c) => c.id),
            categoryId,
          ]
        : [];
    if (!spend(budget, targets.length + 1)) return false;
    for (const channelId of targets) {
      const deleted = await deleteChannel(env, channelId);
      if (!deleted.success) {
        noteFailure(budget, deleted.error);
        logger.warn`作成途中のチャンネルを削除できません: ${channelId} ${deleted.error}`;
        return false;
      }
    }
  }
  const removed = await deleteStaleCreation(
    env,
    record.session_id,
    staleBefore,
  );
  return removed.success;
};
