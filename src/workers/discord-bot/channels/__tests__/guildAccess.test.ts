import { PermissionFlagsBits } from 'discord-api-types/v10';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DiscordApiError, getJson } from '../../discordApi';
import {
  computeGuildPermissions,
  fetchGuildAccess,
  fetchGuildMemberIds,
  MAX_MEMBER_CHECKS,
} from '../guildAccess';

import { err, ok } from '@/types/result';

import type { DiscordBotEnv } from '../../env';

vi.mock('../../discordApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../discordApi')>()),
  getJson: vi.fn(),
}));

const env = {} as DiscordBotEnv;
const GUILD = '100000000000000001';
const USER = '300000000000000001';
const OWNER = '300000000000000009';
const ROLE = '400000000000000001';

const guild = (rolePermissions: bigint, everyone = BigInt(0)) => ({
  name: 'TRPG 鯖',
  owner_id: OWNER,
  roles: [
    { id: GUILD, permissions: everyone.toString() },
    { id: ROLE, permissions: rolePermissions.toString() },
  ],
});

const canManage = (permissions: bigint) =>
  (permissions & PermissionFlagsBits.ManageChannels) !== BigInt(0);

describe('computeGuildPermissions', () => {
  it('持っているロールと @everyone の権限を合算する', () => {
    const permissions = computeGuildPermissions({
      guildId: GUILD,
      guild: guild(PermissionFlagsBits.ManageChannels),
      memberRoleIds: [ROLE],
      discordUserId: USER,
    });
    expect(canManage(permissions)).toBe(true);
  });

  it('持っていないロールの権限は含めない', () => {
    const permissions = computeGuildPermissions({
      guildId: GUILD,
      guild: guild(PermissionFlagsBits.ManageChannels),
      memberRoleIds: [],
      discordUserId: USER,
    });
    expect(canManage(permissions)).toBe(false);
  });

  it('管理者とオーナーはすべての権限を持つ', () => {
    expect(
      canManage(
        computeGuildPermissions({
          guildId: GUILD,
          guild: guild(PermissionFlagsBits.Administrator),
          memberRoleIds: [ROLE],
          discordUserId: USER,
        }),
      ),
    ).toBe(true);
    expect(
      canManage(
        computeGuildPermissions({
          guildId: GUILD,
          guild: guild(BigInt(0)),
          memberRoleIds: [],
          discordUserId: OWNER,
        }),
      ),
    ).toBe(true);
  });
});

describe('fetchGuildAccess', () => {
  beforeEach(() => vi.resetAllMocks());

  it('メンバーでなければ null を返し、サーバー情報は取りに行かない', async () => {
    vi.mocked(getJson).mockResolvedValueOnce(
      err(new DiscordApiError(404, 'Unknown Member')),
    );
    const result = await fetchGuildAccess(env, GUILD, USER);
    expect(result).toEqual(ok(null));
    expect(getJson).toHaveBeenCalledTimes(1);
  });

  it('サーバー名と権限を返す', async () => {
    vi.mocked(getJson)
      .mockResolvedValueOnce(ok({ roles: [ROLE] }))
      .mockResolvedValueOnce(ok(guild(PermissionFlagsBits.ManageChannels)));
    const result = await fetchGuildAccess(env, GUILD, USER);
    expect(result).toEqual(
      ok({ guildName: 'TRPG 鯖', canManageChannels: true }),
    );
  });

  it('想定外の応答は失敗にする', async () => {
    vi.mocked(getJson)
      .mockResolvedValueOnce(ok({ roles: [ROLE] }))
      .mockResolvedValueOnce(ok({ unexpected: true }));
    const result = await fetchGuildAccess(env, GUILD, USER);
    expect(result.success).toBe(false);
  });
});

describe('fetchGuildMemberIds', () => {
  beforeEach(() => vi.resetAllMocks());

  it('参加している人だけを返し、上限を超えた分は確認しない', async () => {
    vi.mocked(getJson).mockImplementation(async (_env, path) =>
      path.endsWith('/members/u1')
        ? err(new DiscordApiError(404, 'Unknown Member'))
        : ok({ roles: [] }),
    );
    const ids = Array.from(
      { length: MAX_MEMBER_CHECKS + 2 },
      (_, i) => `u${i}`,
    );
    const result = await fetchGuildMemberIds(env, GUILD, ids);
    expect(getJson).toHaveBeenCalledTimes(MAX_MEMBER_CHECKS);
    expect(result.success && [...result.data]).toEqual(
      ids.slice(0, MAX_MEMBER_CHECKS).filter((id) => id !== 'u1'),
    );
  });

  it('404 以外の失敗は全体の失敗にする', async () => {
    vi.mocked(getJson).mockResolvedValue(err(new DiscordApiError(500, 'x')));
    const result = await fetchGuildMemberIds(env, GUILD, ['u0']);
    expect(result.success).toBe(false);
  });
});
