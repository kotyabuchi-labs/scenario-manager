import { PermissionFlagsBits } from 'discord-api-types/v10';
import { isNil, splitEvery } from 'ramda';
import { z } from 'zod';

import { getJson, isNotFound } from '../discordApi';

import { parseTimestamp } from '@/lib/dateTime';
import { err, ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';

/** 判定に必要な部分だけを検証する（Discord の応答は信頼しつつ形は確かめる） */
const guildSchema = z.object({
  name: z.string(),
  owner_id: z.string(),
  roles: z.array(z.object({ id: z.string(), permissions: z.string() })),
});
const memberSchema = z.object({
  roles: z.array(z.string()),
  /** タイムアウトが終わる時刻。受けていなければ null */
  communication_disabled_until: z.string().nullish(),
});
type Member = z.infer<typeof memberSchema>;

type GuildForPermissions = Pick<
  z.infer<typeof guildSchema>,
  'owner_id' | 'roles'
>;

const ALL_PERMISSIONS = ~BigInt(0);
const NO_PERMISSIONS = BigInt(0);
/** タイムアウト中のメンバーに残る権限。管理者とオーナーはタイムアウトの影響を受けない */
const TIMED_OUT_PERMISSIONS =
  PermissionFlagsBits.ViewChannel | PermissionFlagsBits.ReadMessageHistory;

/**
 * サーバー全体でのメンバーの権限を計算する（チャンネル個別の上書きは含めない）。
 * オーナーと管理者はすべての権限を持つ。
 */
export const computeGuildPermissions = (
  input: {
    guildId: string;
    guild: GuildForPermissions;
    member: Member;
    discordUserId: string;
  },
  now = new Date(),
): bigint => {
  if (input.guild.owner_id === input.discordUserId) return ALL_PERMISSIONS;
  // @everyone ロールの ID はサーバー ID と同じ。全員が持つ
  const roleIds = new Set([input.guildId, ...input.member.roles]);
  const permissions = input.guild.roles
    .filter((role) => roleIds.has(role.id))
    .reduce((bits, role) => bits | BigInt(role.permissions), NO_PERMISSIONS);
  if ((permissions & PermissionFlagsBits.Administrator) !== NO_PERMISSIONS) {
    return ALL_PERMISSIONS;
  }
  const timeoutEnd = input.member.communication_disabled_until;
  const isTimedOut = !isNil(timeoutEnd) && parseTimestamp(timeoutEnd) > now;
  return isTimedOut ? permissions & TIMED_OUT_PERMISSIONS : permissions;
};

/** チャンネルを作成・管理できる権限か */
export const canManageChannels = (permissions: bigint): boolean =>
  (permissions & PermissionFlagsBits.ManageChannels) !== NO_PERMISSIONS;

type GuildAccess = { guildName: string; canManageChannels: boolean };

const UNEXPECTED_SHAPE = 'Discord のサーバー情報の形が想定と異なります';

type GuildMember = {
  guild: z.infer<typeof guildSchema>;
  permissions: bigint;
};

/** サーバーのメンバー。メンバーでなければ null */
const fetchMember = async (
  env: DiscordBotEnv,
  guildId: string,
  discordUserId: string,
): Promise<Result<Member | null>> => {
  const result = await getJson(
    env,
    `/guilds/${guildId}/members/${discordUserId}`,
  );
  if (!result.success) return isNotFound(result.error) ? ok(null) : result;
  const member = memberSchema.safeParse(result.data);
  return member.success ? ok(member.data) : err(new Error(UNEXPECTED_SHAPE));
};

/** メンバー確認を先に行い、メンバーのときだけサーバー情報を取る。メンバーでなければ null */
const fetchGuildMember = async (
  env: DiscordBotEnv,
  guildId: string,
  discordUserId: string,
): Promise<Result<GuildMember | null>> => {
  const member = await fetchMember(env, guildId, discordUserId);
  if (!member.success) return member;
  if (isNil(member.data)) return ok(null);
  const result = await getJson(env, `/guilds/${guildId}`);
  if (!result.success) return result;
  const guild = guildSchema.safeParse(result.data);
  if (!guild.success) return err(new Error(UNEXPECTED_SHAPE));
  return ok({
    guild: guild.data,
    permissions: computeGuildPermissions({
      guildId,
      guild: guild.data,
      member: member.data,
      discordUserId,
    }),
  });
};

/** そのサーバーでのユーザーの権限。サーバーのメンバーでなければ null */
export const fetchGuildAccess = async (
  env: DiscordBotEnv,
  guildId: string,
  discordUserId: string,
): Promise<Result<GuildAccess | null>> => {
  const member = await fetchGuildMember(env, guildId, discordUserId);
  if (!member.success) return member;
  return ok(
    isNil(member.data)
      ? null
      : {
          guildName: member.data.guild.name,
          canManageChannels: canManageChannels(member.data.permissions),
        },
  );
};

/** そのサーバーでの Bot の権限。頼んだ人がメンバーでないか、チャンネルを管理できないか、Bot がいなければ null */
export const fetchBotPermissions = async (
  env: DiscordBotEnv,
  guildId: string,
  requesterDiscordId: string,
): Promise<Result<bigint | null>> => {
  const requester = await fetchGuildMember(env, guildId, requesterDiscordId);
  if (!requester.success) return requester;
  if (isNil(requester.data) || !canManageChannels(requester.data.permissions)) {
    return ok(null);
  }
  const botUserId = env.DISCORD_APPLICATION_ID;
  const member = await fetchMember(env, guildId, botUserId);
  if (!member.success) return member;
  return ok(
    isNil(member.data)
      ? null
      : computeGuildPermissions({
          guildId,
          guild: requester.data.guild,
          member: member.data,
          discordUserId: botUserId,
        }),
  );
};

/** 参加を同時に確かめる人数。1人でも回数の制限に当たると全体が失敗するので、少しずつ問い合わせる */
const MEMBER_CHECK_BATCH_SIZE = 8;
const MEMBER_CHECK_INTERVAL_MS = 1000;

/**
 * 指定した Discord ID のうち、サーバーに参加している人を返す。
 * 1人あたり Discord API を1回使うため、人数は呼び出し側で抑える
 */
export const fetchGuildMemberIds = async (
  env: DiscordBotEnv,
  guildId: string,
  discordUserIds: string[],
): Promise<Result<Set<string>>> => {
  const members = new Set<string>();
  for (const [index, batch] of splitEvery(
    MEMBER_CHECK_BATCH_SIZE,
    discordUserIds,
  ).entries()) {
    if (index > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, MEMBER_CHECK_INTERVAL_MS),
      );
    }
    const results = await Promise.all(
      batch.map(async (id) => ({
        id,
        result: await getJson(env, `/guilds/${guildId}/members/${id}`),
      })),
    );
    for (const { id, result } of results) {
      if (result.success) {
        members.add(id);
      } else if (!isNotFound(result.error)) {
        return result;
      }
    }
  }
  return ok(members);
};

export type { GuildAccess };
