import { PermissionFlagsBits } from 'discord-api-types/v10';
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

/**
 * 権限を付ける前に、サーバーに参加しているかを確かめる人数の上限。
 * 1人あたり Discord API を1回使うため、サブリクエスト上限（50/回）から逆算して抑える
 */
export const MAX_MEMBER_CHECKS = 10;

/**
 * 指定した Discord ID のうち、サーバーに参加している人を返す。
 * 未参加の人を権限上書きに含めると作成自体が失敗しうるため、先に除く。
 * 上限を超えた分は確認せず、参加していない扱いにする（呼び出し側で優先順に並べる）
 */
export const fetchGuildMemberIds = async (
  env: DiscordBotEnv,
  guildId: string,
  discordUserIds: string[],
): Promise<Result<Set<string>>> => {
  const results = await Promise.all(
    discordUserIds.slice(0, MAX_MEMBER_CHECKS).map(async (id) => ({
      id,
      result: await getJson(env, `/guilds/${guildId}/members/${id}`),
    })),
  );
  const members = new Set<string>();
  for (const { id, result } of results) {
    if (result.success) {
      members.add(id);
    } else if (!isNotFound(result.error)) {
      return result;
    }
  }
  return ok(members);
};

export type { GuildAccess };
