import { PermissionFlagsBits } from 'discord-api-types/v10';
import { splitEvery } from 'ramda';
import { z } from 'zod';

import { getJson, isNotFound } from '../discordApi';

import { err, ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';

/** 判定に必要な部分だけを検証する（Discord の応答は信頼しつつ形は確かめる） */
const guildSchema = z.object({
  name: z.string(),
  owner_id: z.string(),
  roles: z.array(z.object({ id: z.string(), permissions: z.string() })),
});
const memberSchema = z.object({ roles: z.array(z.string()) });

type GuildForPermissions = Pick<
  z.infer<typeof guildSchema>,
  'owner_id' | 'roles'
>;

const ALL_PERMISSIONS = ~BigInt(0);
const NO_PERMISSIONS = BigInt(0);

/**
 * サーバー全体でのメンバーの権限を計算する（チャンネル個別の上書きは含めない）。
 * オーナーと管理者はすべての権限を持つ。
 */
export const computeGuildPermissions = (input: {
  guildId: string;
  guild: GuildForPermissions;
  memberRoleIds: string[];
  discordUserId: string;
}): bigint => {
  if (input.guild.owner_id === input.discordUserId) return ALL_PERMISSIONS;
  // @everyone ロールの ID はサーバー ID と同じ。全員が持つ
  const roleIds = new Set([input.guildId, ...input.memberRoleIds]);
  const permissions = input.guild.roles
    .filter((role) => roleIds.has(role.id))
    .reduce((bits, role) => bits | BigInt(role.permissions), NO_PERMISSIONS);
  return (permissions & PermissionFlagsBits.Administrator) === NO_PERMISSIONS
    ? permissions
    : ALL_PERMISSIONS;
};

/** チャンネルを作成・管理できる権限か */
export const canManageChannels = (permissions: bigint): boolean =>
  (permissions & PermissionFlagsBits.ManageChannels) !== NO_PERMISSIONS;

type GuildAccess = { guildName: string; canManageChannels: boolean };

/**
 * そのサーバーでのユーザーの権限を Discord に問い合わせる。
 * サーバーのメンバーでなければ null。メンバー確認を先に行い、メンバーのときだけサーバー情報を取る。
 */
export const fetchGuildAccess = async (
  env: DiscordBotEnv,
  guildId: string,
  discordUserId: string,
): Promise<Result<GuildAccess | null>> => {
  const memberResult = await getJson(
    env,
    `/guilds/${guildId}/members/${discordUserId}`,
  );
  if (!memberResult.success) {
    return isNotFound(memberResult.error) ? ok(null) : memberResult;
  }
  const guildResult = await getJson(env, `/guilds/${guildId}`);
  if (!guildResult.success) return guildResult;

  const guild = guildSchema.safeParse(guildResult.data);
  const member = memberSchema.safeParse(memberResult.data);
  if (!guild.success || !member.success) {
    return err(new Error('Discord のサーバー情報の形が想定と異なります'));
  }
  const permissions = computeGuildPermissions({
    guildId,
    guild: guild.data,
    memberRoleIds: member.data.roles,
    discordUserId,
  });
  return ok({
    guildName: guild.data.name,
    canManageChannels: canManageChannels(permissions),
  });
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
