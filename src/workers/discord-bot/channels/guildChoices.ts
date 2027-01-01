import { isNil } from 'ramda';

import { isForbidden, isNotFound } from '../discordApi';
import { REQUIRED_BOT_PERMISSIONS } from './access';
import {
  DISCORD_NOT_LINKED,
  fail,
  GUILD_FORBIDDEN,
  INVALID_INPUT,
} from './errors';
import { fetchBotPermissions, fetchGuildAccess } from './guildAccess';
import { fetchSetupGuildIds, fetchUserDiscordId } from './repository';
import { appIdSchema, snowflakeSchema } from './schema';

import { botAuthorizationUrl } from '@/lib/discordUrls';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';
import type {
  BotPermissionCheck,
  ChannelError,
  GuildChoicesPage,
} from './types';

const logger = getAppLogger(['app', 'discord-bot']);

const GUILDS_UNAVAILABLE = fail(
  'UNAVAILABLE',
  'Discord またはサーバーと通信できず、作成先のサーバーを取得できませんでした。',
);

const PERMISSIONS_UNAVAILABLE = fail(
  'UNAVAILABLE',
  'Discord またはサーバーと通信できず、Bot の権限を確認できませんでした。',
);

/** Bot が抜けたサーバー。作れないので、頼んだ人が参加していないのと同じに扱う */
const isGuildInaccessible = (error: Error): boolean =>
  isForbidden(error) || isNotFound(error);

const authorizationUrl = (env: DiscordBotEnv, guildId: string | null) =>
  botAuthorizationUrl({
    applicationId: env.DISCORD_APPLICATION_ID,
    permissions: REQUIRED_BOT_PERMISSIONS.reduce(
      (bits, { bit }) => bits | bit,
      BigInt(0),
    ),
    guildId,
  });

/**
 * /setup 済みのサーバーのうち、頼んだ人が参加しているものを1ページ分返す。
 * 1つでも確かめられなければ全体を失敗にする。一部だけ確かめられないと伝えると、
 * 参加していないサーバーがあることまで伝わるため
 */
export const listGuildChoices = async (
  env: DiscordBotEnv,
  appUserId: string,
  cursor: string | null,
): Promise<Result<GuildChoicesPage, ChannelError>> => {
  if (
    !appIdSchema.safeParse(appUserId).success ||
    !snowflakeSchema.nullable().safeParse(cursor).success
  ) {
    return err(INVALID_INPUT);
  }
  const [discordId, page] = await Promise.all([
    fetchUserDiscordId(env, appUserId),
    fetchSetupGuildIds(env, cursor),
  ]);
  if (!discordId.success) {
    logger.error`作成先のサーバーを取得できません: ${appUserId} ${discordId.error}`;
    return err(GUILDS_UNAVAILABLE);
  }
  if (!page.success) {
    logger.error`作成先のサーバーを取得できません: ${appUserId} ${page.error}`;
    return err(GUILDS_UNAVAILABLE);
  }
  const userDiscordId = discordId.data;
  if (isNil(userDiscordId)) return err(DISCORD_NOT_LINKED);

  const results = await Promise.all(
    page.data.guildIds.map(async (guildId) => ({
      guildId,
      access: await fetchGuildAccess(env, guildId, userDiscordId),
    })),
  );
  const guilds: GuildChoicesPage['guilds'] = [];
  for (const { guildId, access } of results) {
    if (!access.success) {
      if (isGuildInaccessible(access.error)) continue;
      logger.warn`作成先のサーバーを確かめられません: ${guildId} ${access.error}`;
      return err(GUILDS_UNAVAILABLE);
    }
    if (isNil(access.data)) continue;
    guilds.push({
      guildId,
      guildName: access.data.guildName,
      canManage: access.data.canManageChannels,
    });
  }
  return ok({
    guilds,
    nextCursor: page.data.nextCursor,
    botInviteUrl: authorizationUrl(env, null),
  });
};

/**
 * 選んだサーバーで、作成に必要な Bot の権限が足りているかを確かめる。
 * 頼んだ人がそのサーバーに作れなければ、サーバーの様子が伝わらないように、断ったことだけを返す
 */
export const checkBotPermissions = async (
  env: DiscordBotEnv,
  appUserId: string,
  guildId: string,
): Promise<Result<BotPermissionCheck, ChannelError>> => {
  if (
    !appIdSchema.safeParse(appUserId).success ||
    !snowflakeSchema.safeParse(guildId).success
  ) {
    return err(INVALID_INPUT);
  }
  const discordId = await fetchUserDiscordId(env, appUserId);
  if (!discordId.success) {
    logger.error`Bot の権限を確かめられません: ${appUserId} ${discordId.error}`;
    return err(PERMISSIONS_UNAVAILABLE);
  }
  if (isNil(discordId.data)) return err(DISCORD_NOT_LINKED);
  const permissions = await fetchBotPermissions(env, guildId, discordId.data);
  if (!permissions.success) {
    if (isGuildInaccessible(permissions.error)) return err(GUILD_FORBIDDEN);
    logger.warn`Bot の権限を確かめられません: ${guildId} ${permissions.error}`;
    return err(PERMISSIONS_UNAVAILABLE);
  }
  const bits = permissions.data;
  if (isNil(bits)) return err(GUILD_FORBIDDEN);
  return ok({
    missing: REQUIRED_BOT_PERMISSIONS.filter(
      ({ bit }) => (bits & bit) === BigInt(0),
    ).map(({ name }) => name),
    addPermissionsUrl: authorizationUrl(env, guildId),
  });
};
