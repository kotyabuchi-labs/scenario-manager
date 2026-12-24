import { ChannelType } from 'discord-api-types/v10';
import { isNil, uniq } from 'ramda';

import {
  createGuildChannel,
  deleteChannel,
  isForbidden,
  isOutcomeUnknown,
  isRateLimited,
  listGuildChannels,
} from '../discordApi';
import { CLOSED_PHASES } from './constants';
import { fetchGuildAccess, fetchGuildMemberIds } from './guildAccess';
import { buildChannelLayout, MAX_PLAYER_CHANNELS } from './layout';
import { discordIdOf, resolveMemberSets } from './members';
import {
  acquireCreationLock,
  completeCreation,
  fetchChannelSession,
  fetchConfirmedMembers,
  fetchDiscordIds,
  fetchScheduleStarts,
  fetchSetupGuildIds,
  fetchUserDiscordId,
  recordCategory,
  recordUnconfirmedCategory,
  releaseCreationLock,
} from './repository';
import { appIdSchema, createSessionChannelsInputSchema } from './schema';
import { SESSION_CHANNEL_TEMPLATES } from './templates';

import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';
import type { ChannelLayout } from './layout';
import type { LockOutcome } from './repository';
import type {
  ChannelError,
  ChannelErrorCode,
  ChannelParticipantRow,
  ChannelSessionRow,
  ChannelUserRow,
  CreatedSessionChannels,
  CreateSessionChannelsInput,
  ManageableGuild,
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
  'Discord またはサーバーとの通信に失敗しました。時間をおいて再試行してください。',
);
const DISCORD_NOT_LINKED = fail(
  'DISCORD_NOT_LINKED',
  'Discord アカウントが連携されていません。',
);
const RATE_LIMITED = fail(
  'RATE_LIMITED',
  'Discord の操作回数の制限に達しました。数分おいてから再試行してください。',
);
/** Bot が上書きで付与する権限は、Bot 自身もサーバーで持っている必要がある */
const BOT_MISSING_PERMISSIONS = fail(
  'BOT_MISSING_PERMISSIONS',
  'Bot の権限が足りません。サーバー設定で Bot に「チャンネルを見る」「メッセージを送信」「メッセージ履歴を読む」「接続」「発言」「チャンネルの管理」「ロールの管理」を付与してください。',
);
const LOCK_ERRORS: Record<Exclude<LockOutcome, 'ACQUIRED'>, ChannelError> = {
  NO_GUILD: fail(
    'GUILD_NOT_SETUP',
    'このサーバーでは先に /setup を実行してください。',
  ),
  ALREADY_EXISTS: fail(
    'ALREADY_EXISTS',
    'このセッションのチャンネルは作成済みです。',
  ),
  IN_PROGRESS: fail(
    'IN_PROGRESS',
    'チャンネルを作成中か、前回の作成が途中で止まっています。20分ほど待ってから再試行してください。',
  ),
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
    return err(UNAVAILABLE);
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

/** 作成の材料（権限確認済み） */
type CreationContext = {
  session: ChannelSessionRow;
  members: ChannelParticipantRow[];
  users: ChannelUserRow[];
  scheduleStarts: Date[];
  requesterDiscordId: string;
};

/**
 * 作成の材料を集め、権限を確かめる。アプリ側でも確認済みだが、
 * セッションの GM/作成者であること・サーバーでのチャンネル管理権限を Bot 側でも確かめる
 */
const loadCreationContext = async (
  env: DiscordBotEnv,
  input: CreateSessionChannelsInput,
): Promise<Result<CreationContext, ChannelError>> => {
  const [session, members, discordId] = await Promise.all([
    fetchChannelSession(env, input.sessionId),
    fetchConfirmedMembers(env, input.sessionId),
    fetchUserDiscordId(env, input.appUserId),
  ]);
  if (!session.success || !members.success || !discordId.success) {
    logger.error`チャンネル作成の準備に失敗: ${input.sessionId}`;
    return err(UNAVAILABLE);
  }
  const row = session.data;
  if (isNil(row)) return err(fail('NOT_FOUND', 'セッションが見つかりません。'));
  if (
    row.keeper_id !== input.appUserId &&
    row.created_by_id !== input.appUserId
  ) {
    return err(
      fail(
        'FORBIDDEN',
        'チャンネルを作成できるのはセッションの GM か作成者だけです。',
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
  if (isNil(discordId.data)) return err(DISCORD_NOT_LINKED);

  const access = await fetchGuildAccess(env, input.guildId, discordId.data);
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
    ...(isNil(row.keeper_id) ? [] : [row.keeper_id]),
    row.created_by_id,
  ]);
  const [users, scheduleStarts] = await Promise.all([
    fetchDiscordIds(env, memberUserIds),
    row.schedule_phase === 'CONFIRMED'
      ? fetchScheduleStarts(env, input.sessionId)
      : Promise.resolve(ok<Date[]>([])),
  ]);
  if (!users.success || !scheduleStarts.success) return err(UNAVAILABLE);
  return ok({
    session: row,
    members: members.data,
    users: users.data,
    scheduleStarts: scheduleStarts.data,
    requesterDiscordId: discordId.data,
  });
};

/** 作成の途中経過。失敗したときに片付けるカテゴリを覚えておく */
type CreationProgress = {
  categoryId: string | null;
  isCategoryRecorded: boolean;
  /** 作成の応答が届かず、作れたか分からないカテゴリの名前 */
  unconfirmedCategoryName: string | null;
};

/**
 * 失敗したその場で消すチャンネル数の上限。これを超える分は定期処理に任せる。
 * 作成に使った残りで、Workers 無料プランのサブリクエスト上限（50/回）に収め、
 * 利用者への返信の分を残すため
 */
const MAX_IMMEDIATE_DELETIONS = 9;

/**
 * 作ったカテゴリと、その中のチャンネルをすべて消せたら true。
 * 作成の応答だけが届かなかったチャンネルも消すため、中身は Discord に問い合わせる
 */
const deleteCreated = async (
  env: DiscordBotEnv,
  guildId: string,
  categoryId: string,
): Promise<boolean> => {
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
  const { categoryId, isCategoryRecorded, unconfirmedCategoryName } = progress;
  if (!isNil(unconfirmedCategoryName)) {
    const recorded = await recordUnconfirmedCategory(
      env,
      sessionId,
      unconfirmedCategoryName,
      now,
    );
    if (!recorded.success) {
      logger.error`作れたか分からないカテゴリの記録に失敗: ${sessionId} ${recorded.error}`;
    }
    return;
  }
  if (!isNil(categoryId)) {
    const recorded = await recordCategory(env, sessionId, categoryId, now);
    if (!recorded.success) {
      logger.error`片付けるカテゴリの記録に失敗: ${sessionId} ${categoryId} ${recorded.error}`;
      // 作成完了の記録が済んでいるかもしれないので消さない。作成中のままなら定期処理が片付ける
      if (isCategoryRecorded) return;
    }
    if (!(await deleteCreated(env, guildId, categoryId))) return;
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
  const category = await createGuildChannel(env, input.guildId, {
    name: layout.categoryName,
    type: ChannelType.GuildCategory,
    permission_overwrites: layout.categoryOverwrites,
  });
  if (!category.success) {
    if (isOutcomeUnknown(category.error)) {
      progress.unconfirmedCategoryName = layout.categoryName;
    }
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
      name: spec.name,
      type: spec.type,
      parent_id: category.data,
      permission_overwrites: spec.permissionOverwrites,
    });
    if (!created.success) return created;
    channels.push({
      channel_id: created.data,
      name: spec.name,
      kind: spec.type === ChannelType.GuildVoice ? 'voice' : 'text',
      audience: spec.audience,
      slot: spec.slot,
      assigned_discord_user_id: spec.assignedDiscordUserId,
    });
  }
  return ok({ categoryId: category.data, channels });
};

/** ロック取得後の作成本体。失敗したときの片付けは呼び出し側が行う */
const createAndRecord = async (
  env: DiscordBotEnv,
  input: CreateSessionChannelsInput,
  context: CreationContext,
  progress: CreationProgress,
  now: Date,
): Promise<Result<CreatedSessionChannels, ChannelError>> => {
  const resolved = resolveMemberSets(
    context.session,
    context.members,
    context.users,
  );
  // サーバー未参加の人を権限上書きに含めると作成が失敗しうるため先に除く。
  // 依頼者は確認済み。確認の上限に収まるよう GM → PL → 観戦者の順に並べる
  const candidates = uniq([
    ...resolved.keepers,
    ...resolved.players,
    ...resolved.spectators,
  ]).filter((id) => id !== context.requesterDiscordId);
  const guildMembers = await fetchGuildMemberIds(
    env,
    input.guildId,
    candidates,
  );
  if (!guildMembers.success) return err(toChannelError(guildMembers.error));
  const isInGuild = (id: string) =>
    id === context.requesterDiscordId || guildMembers.data.has(id);

  const granted = {
    keepers: resolved.keepers.filter(isInGuild),
    players: resolved.players.filter(isInGuild),
    spectators: resolved.spectators.filter(isInGuild),
  };
  const layout = buildChannelLayout({
    template: SESSION_CHANNEL_TEMPLATES[input.templateId],
    sessionName: context.session.session_name,
    scheduleStarts: context.scheduleStarts,
    playerSlotCount: Math.min(
      context.session.recruited_player_count ??
        context.session.max_participant_count,
      MAX_PLAYER_CHANNELS,
    ),
    guildId: input.guildId,
    botUserId: env.DISCORD_APPLICATION_ID,
    keeperDiscordUserIds: granted.keepers,
    playerDiscordUserIds: granted.players,
    spectatorDiscordUserIds: granted.spectators,
  });

  const created = await createChannels(env, input, layout, progress, now);
  if (!created.success) {
    logger.warn`チャンネル作成に失敗: ${input.sessionId} ${created.error}`;
    return err(toChannelError(created.error));
  }
  // 次回以降の同期で差分を取るため、権限を付けた人とカテゴリ名を記録する
  const saved = await completeCreation(
    env,
    input.sessionId,
    {
      ...created.data,
      categoryName: layout.categoryName,
      syncedMembers: granted,
    },
    now,
  );
  if (!saved.success) {
    // 記録できないとチャンネルの同期も削除もできないため、失敗にする
    logger.error`作成記録の保存に失敗: ${input.sessionId} ${saved.error}`;
    return err(UNAVAILABLE);
  }

  const firstText = layout.channels.findIndex(
    (spec) => spec.type === ChannelType.GuildText,
  );
  const linkChannelId =
    created.data.channels[firstText]?.channel_id ?? created.data.categoryId;
  // Discord 未連携・サーバー未参加・確認上限超えで、権限を付けられなかった参加者
  const skippedMemberCount = context.members.filter((member) => {
    const discordId = discordIdOf(context.users, member.user_id);
    return isNil(discordId) || !isInGuild(discordId);
  }).length;
  return ok({
    guildId: input.guildId,
    categoryId: created.data.categoryId,
    channelUrl: `${DISCORD_CHANNEL_URL_BASE}/${input.guildId}/${linkChannelId}`,
    playerChannelCount: layout.channels.filter((c) => !isNil(c.slot)).length,
    skippedMemberCount,
  });
};

/**
 * セッション用のカテゴリとチャンネルをテンプレートに沿って作成する
 */
export const createSessionChannels = async (
  env: DiscordBotEnv,
  rawInput: CreateSessionChannelsInput,
  now: Date = new Date(),
): Promise<Result<CreatedSessionChannels, ChannelError>> => {
  const parsed = createSessionChannelsInputSchema.safeParse(rawInput);
  if (!parsed.success) return err(INVALID_INPUT);
  const input = parsed.data;

  const context = await loadCreationContext(env, input);
  if (!context.success) return context;

  const lock = await acquireCreationLock(
    env,
    {
      sessionId: input.sessionId,
      guildId: input.guildId,
      templateId: input.templateId,
    },
    now,
  );
  if (!lock.success) return err(UNAVAILABLE);
  if (lock.data !== 'ACQUIRED') return err(LOCK_ERRORS[lock.data]);

  const progress: CreationProgress = {
    categoryId: null,
    isCategoryRecorded: false,
    unconfirmedCategoryName: null,
  };
  let result: Result<CreatedSessionChannels, ChannelError> = err(UNAVAILABLE);
  try {
    result = await createAndRecord(env, input, context.data, progress, now);
  } catch (e) {
    logger.error`チャンネル作成で例外: ${input.sessionId} ${e}`;
  }
  if (!result.success) await abandonCreation(env, input, progress, now);
  return result;
};
