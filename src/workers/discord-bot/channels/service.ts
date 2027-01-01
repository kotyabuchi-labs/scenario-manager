import { ChannelType } from 'discord-api-types/v10';
import { isEmpty, isNil, uniq } from 'ramda';

import {
  createGuildChannel,
  deleteChannel,
  isForbidden,
  isOutcomeUnknown,
  isRateLimited,
  listGuildChannels,
} from '../discordApi';
import {
  MAX_CHECKS_ON_CREATION,
  MAX_CONFIRMATION_CHECKS,
  MAX_CREATION_REQUESTS,
} from './budget';
import { CLOSED_PHASES } from './constants';
import { findNoticeChannel } from './deletion';
import { fetchGuildAccess, fetchGuildMemberIds } from './guildAccess';
import { buildChannelLayout } from './layout';
import { filterViewers, resolveMembership } from './members';
import { fetchRemainingChannelIds } from './remainingChannels';
import {
  acquireCreationLock,
  completeCreation,
  fetchConfirmedMembers,
  fetchCreationSession,
  fetchDiscordIds,
  fetchRequester,
  fetchSetupGuildIds,
  fetchUserDiscordId,
  recordCategory,
  recordCategoryName,
  releaseCreationLock,
  retakeDeletedRecord,
} from './repository';
import {
  appIdSchema,
  createSessionChannelsInputSchema,
  parseChannelIds,
} from './schema';

import {
  CHANNEL_TEMPLATE_PRESETS,
  channelTemplatePresetIdSchema,
  DEFAULT_TEMPLATE_ID,
} from '@/lib/channelTemplates/presets';
import { templateChannelsSchema } from '@/lib/channelTemplates/schema';
import { parseTimestamp } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';
import type { DiscordBotEnv } from '../env';
import type { SessionViewers } from './access';
import type { ChannelLayout } from './layout';
import type { SessionMembership } from './members';
import type {
  CreationLock,
  CreationSessionRow,
  LockOutcome,
  RequesterRow,
  TemplateRow,
} from './repository';
import type {
  ChannelCreation,
  ChannelError,
  ChannelErrorCode,
  ChannelParticipantRow,
  ChannelState,
  ChannelUserRow,
  CreatedSessionChannels,
  CreateSessionChannelsInput,
  ManageableGuild,
  PendingMembers,
  StoredChannel,
} from './types';

const logger = getAppLogger(['app', 'discord-bot']);
const DISCORD_CHANNEL_URL_BASE = 'https://discord.com/channels';

const fail = (code: ChannelErrorCode, message: string): ChannelError => ({
  code,
  message,
});

const INVALID_INPUT = fail('INVALID_INPUT', '指定内容が正しくありません。');
const UNAVAILABLE = fail(
  'UNAVAILABLE',
  'Discord またはサーバーと通信できず、チャンネルを作成できませんでした。',
);
const GUILDS_UNAVAILABLE = fail(
  'UNAVAILABLE',
  'Discord またはサーバーと通信できず、作成先のサーバーを取得できませんでした。',
);
const DISCORD_NOT_LINKED = fail(
  'DISCORD_NOT_LINKED',
  'Discord アカウントが連携されていません。',
);
const RATE_LIMITED = fail(
  'RATE_LIMITED',
  'Discord の操作回数の制限に達したため、チャンネルを作成できませんでした。数分おいてから、もう一度実行してください。',
);
/** Bot が上書きで付与する権限は、Bot 自身もサーバーで持っている必要がある */
const BOT_MISSING_PERMISSIONS = fail(
  'BOT_MISSING_PERMISSIONS',
  'Bot の権限が足りません。サーバー設定で Bot に「チャンネルを見る」「メッセージを送信」「スレッドでメッセージを送信」「公開スレッドの作成」「非公開スレッドの作成」「メッセージ履歴を読む」「接続」「発言」「動画」「チャンネルの管理」「ロールの管理」を付与してください。',
);
const TEMPLATE_NOT_FOUND = fail(
  'TEMPLATE_NOT_FOUND',
  'テンプレートが見つかりません。テンプレートを選び直してください。',
);
const TEMPLATE_INVALID = fail(
  'TEMPLATE_INVALID',
  'テンプレートの内容を読み取れません。アプリで保存し直すか、別のテンプレートを選んでください。',
);
const LOCK_ERRORS: Record<
  Exclude<LockOutcome['status'], 'ACQUIRED' | 'ALREADY_EXISTS'>,
  ChannelError
> = {
  NO_GUILD: fail(
    'GUILD_NOT_SETUP',
    'このサーバーでは先に /setup を実行してください。',
  ),
  DELETING: fail(
    'IN_PROGRESS',
    'チャンネルを削除しています。終わってから、もう一度実行してください。',
  ),
  IN_PROGRESS: fail(
    'IN_PROGRESS',
    'チャンネルを作成中か、前回の作成が途中で止まっています。20分ほど待ってから、もう一度実行してください。',
  ),
};

/** 作成済み。セッション詳細へのリンクを添えて、先に消すように促す */
const alreadyExists = (
  env: DiscordBotEnv,
  { sessionId, guildId }: CreationLock,
  createdGuildId: string,
): ChannelError => {
  // /channels-delete は、チャンネルのあるサーバーでしか使えない
  const message =
    createdGuildId === guildId
      ? 'このセッションのチャンネルは作成済みです。作り直すときは、先に /channels-delete かセッション詳細で削除してください。'
      : 'このセッションのチャンネルは、別のサーバーに作成済みです。作り直すときは、先にセッション詳細で削除してください。';
  return fail(
    'ALREADY_EXISTS',
    `${message}\n${env.APP_BASE_URL}/sessions/${sessionId}`,
  );
};

/** Discord API の失敗を利用者向けのエラーにする */
const toChannelError = (error: Error): ChannelError => {
  if (isForbidden(error)) return BOT_MISSING_PERMISSIONS;
  if (isRateLimited(error)) return RATE_LIMITED;
  return UNAVAILABLE;
};

/**
 * ユーザーがチャンネルを作れるサーバー（/setup 済みで「チャンネルの管理」権限があるもの）
 */
export const listManageableGuilds = async (
  env: DiscordBotEnv,
  appUserId: string,
): Promise<Result<ManageableGuild[], ChannelError>> => {
  if (!appIdSchema.safeParse(appUserId).success) return err(INVALID_INPUT);
  const [discordId, guildIds] = await Promise.all([
    fetchUserDiscordId(env, appUserId),
    fetchSetupGuildIds(env),
  ]);
  if (!discordId.success || !guildIds.success) {
    logger.error`作成先サーバーの取得に失敗: ${appUserId}`;
    return err(GUILDS_UNAVAILABLE);
  }
  if (isNil(discordId.data)) return err(DISCORD_NOT_LINKED);

  const userDiscordId = discordId.data;
  const results = await Promise.all(
    guildIds.data.map(async (guildId) => ({
      guildId,
      access: await fetchGuildAccess(env, guildId, userDiscordId),
    })),
  );
  // 一部のサーバーで確認に失敗しても、確認できたサーバーは候補に出す
  return ok(
    results.flatMap(({ guildId, access }) => {
      if (!access.success) {
        logger.warn`サーバー権限の確認に失敗: ${guildId} ${access.error}`;
        return [];
      }
      return !isNil(access.data) && access.data.canManageChannels
        ? [{ guildId, guildName: access.data.guildName }]
        : [];
    }),
  );
};

/** 作成に使う構成 */
type CreationTemplate = {
  id: string;
  name: string;
  channels: TemplateChannel[];
};

type TemplateSelection = {
  id: string;
  /** 利用者が作ったテンプレートの行。既定のものと、見つからないときは無い */
  row: TemplateRow | null | undefined;
};

/** 使う構成を選ぶ。指定が無ければ、セッションに選ばれているものを使う */
const selectTemplate = (
  specifiedId: string | null,
  requester: RequesterRow,
  session: CreationSessionRow,
): TemplateSelection => {
  if (!isNil(specifiedId)) {
    return { id: specifiedId, row: requester.discord_channel_templates[0] };
  }
  const chosen = session.session_channel_templates;
  return {
    id: chosen?.template_id ?? chosen?.preset_id ?? DEFAULT_TEMPLATE_ID,
    row: chosen?.discord_channel_templates,
  };
};

/** 作る構成を決める。利用者のテンプレートは、いまの規則に合うものだけを使う */
const resolveTemplate = ({
  id,
  row,
}: TemplateSelection): Result<CreationTemplate, ChannelError> => {
  const preset = channelTemplatePresetIdSchema.safeParse(id);
  if (preset.success) {
    const { name, channels } = CHANNEL_TEMPLATE_PRESETS[preset.data];
    return ok({ id, name, channels });
  }
  if (isNil(row)) return err(TEMPLATE_NOT_FOUND);
  const channels = templateChannelsSchema.safeParse(row.channels);
  if (channels.success)
    return ok({ id, name: row.name, channels: channels.data });
  logger.warn`テンプレートの内容が規則に合いません: ${id} ${channels.error}`;
  return err(TEMPLATE_INVALID);
};

/** 作成の材料（権限確認済み） */
type CreationContext = {
  session: CreationSessionRow;
  template: CreationTemplate;
  members: ChannelParticipantRow[];
  users: ChannelUserRow[];
  scheduleStarts: Date[];
  requesterDiscordId: string;
};

/**
 * 作成の材料を集め、権限を確かめる。アプリ側でも確認済みだが、
 * セッションの主催者であること・サーバーでのチャンネル管理権限を Bot 側でも確かめる
 */
const loadCreationContext = async (
  env: DiscordBotEnv,
  input: CreateSessionChannelsInput,
): Promise<Result<CreationContext, ChannelError>> => {
  const [session, members, requester] = await Promise.all([
    fetchCreationSession(env, input.sessionId),
    fetchConfirmedMembers(env, input.sessionId),
    fetchRequester(env, input.appUserId, input.templateId),
  ]);
  if (!session.success || !members.success || !requester.success) {
    logger.error`チャンネル作成の準備に失敗: ${input.sessionId}`;
    return err(UNAVAILABLE);
  }
  const row = session.data;
  if (isNil(row)) return err(fail('NOT_FOUND', 'セッションが見つかりません。'));
  if (!row.manager_ids.includes(input.appUserId)) {
    return err(
      fail(
        'FORBIDDEN',
        'チャンネルを作成できるのはセッションの主催者だけです。',
      ),
    );
  }
  if (CLOSED_PHASES.includes(row.session_phase)) {
    return err(
      fail(
        'FORBIDDEN',
        '終了・中止したセッションにはチャンネルを作成できません。',
      ),
    );
  }
  const requesterDiscordId = requester.data?.discord_account_id;
  if (isNil(requester.data) || isNil(requesterDiscordId)) {
    return err(DISCORD_NOT_LINKED);
  }
  const template = resolveTemplate(
    selectTemplate(input.templateId, requester.data, row),
  );
  if (!template.success) return template;

  const access = await fetchGuildAccess(env, input.guildId, requesterDiscordId);
  if (!access.success) return err(toChannelError(access.error));
  if (isNil(access.data) || !access.data.canManageChannels) {
    return err(
      fail(
        'FORBIDDEN',
        'このサーバーで「チャンネルの管理」権限を持っていないため作成できません。',
      ),
    );
  }

  const memberUserIds = uniq([
    ...members.data.map((m) => m.user_id),
    ...row.manager_ids,
  ]);
  const users = await fetchDiscordIds(env, memberUserIds);
  if (!users.success) return err(UNAVAILABLE);
  return ok({
    session: row,
    template: template.data,
    members: members.data,
    users: users.data,
    scheduleStarts:
      row.schedule_phase === 'CONFIRMED'
        ? row.game_schedule_time_blocks.map((b) => parseTimestamp(b.start_at))
        : [],
    requesterDiscordId,
  });
};

/**
 * 作成中の記録を取る。作成済みでも、Discord で手ですべて消されていれば取り直す。
 * 1つでも残っているうちに作ると二重になるので、確かめられないときも作らない
 */
const startCreation = async (
  env: DiscordBotEnv,
  lock: CreationLock,
  now: Date,
): Promise<Result<void, ChannelError>> => {
  const acquired = await acquireCreationLock(env, lock, now);
  if (!acquired.success) {
    logger.error`作成の記録を取れません: ${lock.sessionId} ${acquired.error}`;
    return err(UNAVAILABLE);
  }
  if (acquired.data.status === 'ACQUIRED') return ok(undefined);
  if (acquired.data.status !== 'ALREADY_EXISTS') {
    return err(LOCK_ERRORS[acquired.data.status]);
  }

  const { guild_id, category_id, channels } = acquired.data.record;
  const channelIds = parseChannelIds(channels);
  if (isNil(category_id) || isNil(channelIds)) {
    return err(alreadyExists(env, lock, guild_id));
  }
  const remainingIds = await fetchRemainingChannelIds(env, guild_id, [
    ...channelIds,
    category_id,
  ]);
  if (!remainingIds.success) {
    logger.warn`作成済みのチャンネルを確かめられません: ${lock.sessionId} ${remainingIds.error}`;
    return err(UNAVAILABLE);
  }
  if (!isEmpty(remainingIds.data))
    return err(alreadyExists(env, lock, guild_id));
  const retaken = await retakeDeletedRecord(env, lock, category_id, now);
  if (!retaken.success) {
    logger.error`作成の記録を取り直せません: ${lock.sessionId} ${retaken.error}`;
    return err(UNAVAILABLE);
  }
  return retaken.data ? ok(undefined) : err(LOCK_ERRORS.IN_PROGRESS);
};

/** 作成の途中経過。失敗したときに片付けるカテゴリを覚えておく */
type CreationProgress = {
  categoryId: string | null;
  /** 作れたと分かっている、カテゴリの中のチャンネルの数 */
  childCount: number;
  isCategoryRecorded: boolean;
  /** 作成の応答が届かず、カテゴリを作れたか分からない */
  isCategoryUnconfirmed: boolean;
};

/**
 * 失敗したその場で消すチャンネル数の上限。これを超える分は定期処理に任せる。
 * 作成に使った残りで、Workers 無料プランのサブリクエスト上限（50/回）に収め、
 * 利用者への返信の分を残すため
 */
const MAX_IMMEDIATE_DELETIONS = 8;

/**
 * 作ったカテゴリと、その中のチャンネルをすべて消せたら true。
 * 作成の応答だけが届かなかったチャンネルも消すため、中身は Discord に問い合わせる
 */
const deleteCreated = async (
  env: DiscordBotEnv,
  guildId: string,
  categoryId: string,
  knownChildCount: number,
): Promise<boolean> => {
  // その場で消しきれないと分かっていれば、問い合わせの1回も使わない
  if (knownChildCount + 1 > MAX_IMMEDIATE_DELETIONS) return false;
  const listed = await listGuildChannels(env, guildId);
  if (!listed.success) {
    logger.warn`作成途中のチャンネルを確認できません: ${categoryId} ${listed.error}`;
    return false;
  }
  const childIds = listed.data
    .filter(({ parentId }) => parentId === categoryId)
    .map(({ id }) => id);
  if (childIds.length + 1 > MAX_IMMEDIATE_DELETIONS) return false;
  // 子チャンネルが残っているうちにカテゴリを消すと、残りを追えなくなるため最後に消す
  for (const channelId of [...childIds, categoryId]) {
    const deleted = await deleteChannel(env, channelId);
    if (!deleted.success) {
      logger.warn`作成途中のチャンネルを削除できません: ${channelId} ${deleted.error}`;
      return false;
    }
  }
  return true;
};

/**
 * 作成をやめる。作ったものを片付けられたら、すぐ再試行できるように作成中の記録を消す。
 * 片付けきれなければ、定期処理が続きを片付けられるように、カテゴリの記録を残す
 */
const abandonCreation = async (
  env: DiscordBotEnv,
  { sessionId, guildId }: CreateSessionChannelsInput,
  progress: CreationProgress,
  now: Date,
): Promise<void> => {
  const { categoryId, childCount, isCategoryRecorded, isCategoryUnconfirmed } =
    progress;
  // 作る前に記録した名前で、定期処理が探して片付ける
  if (isCategoryUnconfirmed) return;
  if (!isNil(categoryId)) {
    const recorded = await recordCategory(env, sessionId, categoryId, now);
    if (!recorded.success) {
      logger.error`片付けるカテゴリの記録に失敗: ${sessionId} ${categoryId} ${recorded.error}`;
      // 作成完了の記録が済んでいるかもしれないので消さない。作成中のままなら定期処理が片付ける
      if (isCategoryRecorded) return;
    }
    if (!(await deleteCreated(env, guildId, categoryId, childCount))) return;
  }
  const released = await releaseCreationLock(env, sessionId);
  if (!released.success) {
    logger.error`作成中の記録の消去に失敗: ${sessionId} ${released.error}`;
  }
};

/** レイアウトどおりに作成する */
const createChannels = async (
  env: DiscordBotEnv,
  input: CreateSessionChannelsInput,
  layout: ChannelLayout,
  progress: CreationProgress,
  now: Date,
): Promise<Result<{ categoryId: string; channels: StoredChannel[] }>> => {
  // 作った後の記録も片付けもできなかったときに、定期処理が探せるように、先に名前を残す
  const named = await recordCategoryName(
    env,
    input.sessionId,
    layout.categoryName,
    now,
  );
  if (!named.success) return named;
  const category = await createGuildChannel(env, input.guildId, {
    name: layout.categoryName,
    type: ChannelType.GuildCategory,
    permission_overwrites: layout.categoryOverwrites,
  });
  if (!category.success) {
    progress.isCategoryUnconfirmed = isOutcomeUnknown(category.error);
    return category;
  }
  progress.categoryId = category.data;
  // 途中で打ち切られても定期処理が片付けられるよう、記録できてから中身を作る
  const recorded = await recordCategory(
    env,
    input.sessionId,
    category.data,
    now,
  );
  if (!recorded.success) return recorded;
  progress.isCategoryRecorded = true;

  const channels: StoredChannel[] = [];
  for (const spec of layout.channels) {
    const created = await createGuildChannel(env, input.guildId, {
      name: spec.stored.name,
      type: spec.type,
      parent_id: category.data,
      permission_overwrites: spec.permissionOverwrites,
    });
    if (!created.success) return created;
    channels.push({ channel_id: created.data, ...spec.stored });
    progress.childCount = channels.length;
  }
  return ok({ categoryId: category.data, channels });
};

const layoutOf = (
  env: DiscordBotEnv,
  { guildId }: CreateSessionChannelsInput,
  { template, session, scheduleStarts }: CreationContext,
  playerSlotCount: number,
  viewers: SessionViewers,
): ChannelLayout =>
  buildChannelLayout({
    templateChannels: template.channels,
    sessionName: session.session_name,
    scheduleStarts,
    playerSlotCount,
    guildId,
    botUserId: env.DISCORD_APPLICATION_ID,
    viewers,
  });

/** 作る前に参加を確かめる人と、作成と同じ処理で確かめられる人数 */
type CreationPlan = {
  membership: SessionMembership;
  /** 確かめる順（GM → PL → 観戦者）に並べた Discord ID。依頼者は確認済みなので含まない */
  candidates: string[];
  checksOnCreation: number;
};

const planCreation = (
  env: DiscordBotEnv,
  input: CreateSessionChannelsInput,
  context: CreationContext,
): CreationPlan => {
  const membership = resolveMembership(
    context.session,
    context.members,
    context.users,
    [],
  );
  const { viewers, playerSlotCount } = membership;
  const layout = layoutOf(env, input, context, playerSlotCount, viewers);
  return {
    membership,
    candidates: [
      ...viewers.keepers,
      ...viewers.players,
      ...viewers.spectators,
    ].filter((id) => id !== context.requesterDiscordId),
    checksOnCreation: Math.min(
      MAX_CHECKS_ON_CREATION,
      MAX_CREATION_REQUESTS - layout.channels.length,
    ),
  };
};

type Attendance = {
  /** サーバーに参加していると確かめた Discord ID */
  presentIds: Set<string>;
  pendingMembers: PendingMembers;
};

/** 候補の先頭から limit 人までの参加を確かめ、まだ入れない人を分ける */
const checkAttendance = async (
  env: DiscordBotEnv,
  guildId: string,
  { users, requesterDiscordId }: CreationContext,
  candidates: string[],
  limit: number,
): Promise<Result<Attendance, ChannelError>> => {
  const checked = candidates.slice(0, limit);
  const present = await fetchGuildMemberIds(env, guildId, checked);
  if (!present.success) return err(toChannelError(present.error));
  const namesOf = (discordIds: string[]) =>
    discordIds.flatMap(
      (id) => users.find((u) => u.discord_account_id === id)?.nickname ?? [],
    );
  return ok({
    presentIds: new Set([requesterDiscordId, ...present.data]),
    pendingMembers: {
      notInGuild: namesOf(checked.filter((id) => !present.data.has(id))),
      notLinked: users
        .filter((u) => isNil(u.discord_account_id))
        .map((u) => u.nickname),
      unchecked: namesOf(candidates.slice(limit)),
    },
  });
};

/** ロック取得後の作成本体。失敗したときの片付けは呼び出し側が行う */
const createAndRecord = async (
  env: DiscordBotEnv,
  input: CreateSessionChannelsInput,
  context: CreationContext,
  { slots, playerSlotCount, viewers: allViewers }: SessionMembership,
  { presentIds, pendingMembers }: Attendance,
  progress: CreationProgress,
  now: Date,
): Promise<Result<CreatedSessionChannels, ChannelError>> => {
  // サーバー未参加の人を権限上書きに含めると作成が失敗しうるため先に除く
  const viewers = filterViewers(allViewers, (id) => presentIds.has(id));
  const layout = layoutOf(env, input, context, playerSlotCount, viewers);

  const created = await createChannels(env, input, layout, progress, now);
  if (!created.success) {
    logger.warn`チャンネル作成に失敗: ${input.sessionId} ${created.error}`;
    return err(toChannelError(created.error));
  }
  // 次回以降の同期で差分を取るため、付けた権限・番号の担当・カテゴリ名を記録する
  const { categoryId, channels } = created.data;
  const state: ChannelState = {
    channels,
    synced: { keepers: viewers.keepers, slots },
  };
  const saved = await completeCreation(
    env,
    input.sessionId,
    { categoryId, categoryName: layout.categoryName, state },
    now,
  );
  if (!saved.success) {
    // 記録できないとチャンネルの同期も削除もできないため、失敗にする
    logger.error`作成記録の保存に失敗: ${input.sessionId} ${saved.error}`;
    return err(UNAVAILABLE);
  }

  const linkChannelId = findNoticeChannel(channels)?.channel_id ?? categoryId;
  return ok({
    guildId: input.guildId,
    categoryId,
    templateName: context.template.name,
    channelUrl: `${DISCORD_CHANNEL_URL_BASE}/${input.guildId}/${linkChannelId}`,
    playerChannelCount: channels.filter((c) => !isNil(c.slot)).length,
    pendingMembers,
  });
};

type CreationStep<T> = (
  input: CreateSessionChannelsInput,
  context: CreationContext,
  progress: CreationProgress,
) => Promise<Result<T, ChannelError>>;

/** 権限を確かめ、作成中の記録を取ってから step を行う。失敗したら、作ったものと記録を片付ける */
const withCreationLock = async <T>(
  env: DiscordBotEnv,
  rawInput: CreateSessionChannelsInput,
  now: Date,
  step: CreationStep<T>,
): Promise<Result<T, ChannelError>> => {
  const parsed = createSessionChannelsInputSchema.safeParse(rawInput);
  if (!parsed.success) return err(INVALID_INPUT);
  const input = parsed.data;

  const context = await loadCreationContext(env, input);
  if (!context.success) return context;

  const started = await startCreation(
    env,
    {
      sessionId: input.sessionId,
      guildId: input.guildId,
      templateId: context.data.template.id,
      templateName: context.data.template.name,
    },
    now,
  );
  if (!started.success) return started;

  const progress: CreationProgress = {
    categoryId: null,
    childCount: 0,
    isCategoryRecorded: false,
    isCategoryUnconfirmed: false,
  };
  let result: Result<T, ChannelError> = err(UNAVAILABLE);
  try {
    result = await step(input, context.data, progress);
  } catch (e) {
    logger.error`チャンネル作成で例外: ${input.sessionId} ${e}`;
  }
  if (!result.success) await abandonCreation(env, input, progress, now);
  return result;
};

/**
 * セッション用のカテゴリとチャンネルをテンプレートに沿って作成する。
 * まだ入れない人がいても作り、その人たちの名前を返す
 */
export const createSessionChannels = (
  env: DiscordBotEnv,
  rawInput: CreateSessionChannelsInput,
  now: Date = new Date(),
): Promise<Result<CreatedSessionChannels, ChannelError>> =>
  withCreationLock(env, rawInput, now, async (input, context, progress) => {
    const plan = planCreation(env, input, context);
    const attendance = await checkAttendance(
      env,
      input.guildId,
      context,
      plan.candidates,
      plan.checksOnCreation,
    );
    if (!attendance.success) return attendance;
    return createAndRecord(
      env,
      input,
      context,
      plan.membership,
      attendance.data,
      progress,
      now,
    );
  });

/**
 * 全員が入れるときだけ作成する。まだ入れない人がいれば、何も作らずに名前を返す。
 * 確認と作成が1回の処理の呼び出しの上限に収まらないときも、確認だけをして作らない
 */
export const createChannelsIfEveryoneCanJoin = (
  env: DiscordBotEnv,
  rawInput: CreateSessionChannelsInput,
  now: Date = new Date(),
): Promise<Result<ChannelCreation, ChannelError>> =>
  withCreationLock<ChannelCreation>(
    env,
    rawInput,
    now,
    async (input, context, progress) => {
      const { membership, candidates, checksOnCreation } = planCreation(
        env,
        input,
        context,
      );
      const attendance = await checkAttendance(
        env,
        input.guildId,
        context,
        candidates,
        MAX_CONFIRMATION_CHECKS,
      );
      if (!attendance.success) return attendance;
      const { pendingMembers } = attendance.data;
      if (
        isEmpty(pendingMembers.notInGuild) &&
        isEmpty(pendingMembers.notLinked) &&
        candidates.length <= checksOnCreation
      ) {
        const created = await createAndRecord(
          env,
          input,
          context,
          membership,
          attendance.data,
          progress,
          now,
        );
        return created.success
          ? ok({ status: 'CREATED', created: created.data })
          : created;
      }
      // 確認を待つ間に、ほかの主催者の作成や次の「このまま作成」を止めない
      const released = await releaseCreationLock(env, input.sessionId);
      if (!released.success) {
        logger.error`確認の前に作成中の記録を消せません: ${input.sessionId} ${released.error}`;
        return err(UNAVAILABLE);
      }
      return ok({
        status: 'UNCONFIRMED',
        sessionName: context.session.session_name,
        // 調整中は、前回の日程が残っていることがある
        scheduleDate:
          context.session.schedule_phase === 'CONFIRMED'
            ? context.session.schedule_date
            : null,
        pendingMembers,
      });
    },
  );
