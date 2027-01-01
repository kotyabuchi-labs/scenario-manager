import { PermissionFlagsBits } from 'discord-api-types/v10';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DiscordApiError, getJson } from '../../discordApi';
import {
  computeGuildPermissions,
  fetchGuildAccess,
  fetchGuildMemberIds,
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
      member: { roles: [ROLE] },
      discordUserId: USER,
    });
    expect(canManage(permissions)).toBe(true);
  });

  it('持っていないロールの権限は含めない', () => {
    const permissions = computeGuildPermissions({
      guildId: GUILD,
      guild: guild(PermissionFlagsBits.ManageChannels),
      member: { roles: [] },
      discordUserId: USER,
    });
    expect(canManage(permissions)).toBe(false);
  });

  it.each([
    ['タイムアウト中', '2026-12-09T03:00:01Z', false],
    ['タイムアウトが終わったあと', '2026-12-09T03:00:00Z', true],
  ])('%sのメンバーがチャンネルを管理できるか', (_name, until, expected) => {
    const permissions = computeGuildPermissions(
      {
        guildId: GUILD,
        guild: guild(PermissionFlagsBits.ManageChannels),
        member: { roles: [ROLE], communication_disabled_until: until },
        discordUserId: USER,
      },
      new Date('2026-12-09T03:00:00Z'),
    );
    expect(canManage(permissions)).toBe(expected);
  });

  it('管理者とオーナーはすべての権限を持つ', () => {
    expect(
      canManage(
        computeGuildPermissions({
          guildId: GUILD,
          guild: guild(PermissionFlagsBits.Administrator),
          member: { roles: [ROLE] },
          discordUserId: USER,
        }),
      ),
    ).toBe(true);
    expect(
      canManage(
        computeGuildPermissions({
          guildId: GUILD,
          guild: guild(BigInt(0)),
          member: { roles: [] },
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

  it('参加している人だけを返す', async () => {
    vi.mocked(getJson).mockImplementation(async (_env, path) =>
      path.endsWith('/members/u1')
        ? err(new DiscordApiError(404, 'Unknown Member'))
        : ok({ roles: [] }),
    );
    const result = await fetchGuildMemberIds(env, GUILD, ['u0', 'u1', 'u2']);
    expect(result.success && [...result.data]).toEqual(['u0', 'u2']);
  });

  it('大人数は8人ずつ、間をあけて確かめる', async () => {
    vi.useFakeTimers();
    vi.mocked(getJson).mockResolvedValue(ok({ roles: [] }));
    const ids = Array.from({ length: 20 }, (_, index) => `u${index}`);
    const result = fetchGuildMemberIds(env, GUILD, ids);
    await vi.advanceTimersByTimeAsync(999);
    expect(getJson).toHaveBeenCalledTimes(8);
    await vi.advanceTimersByTimeAsync(1);
    expect(getJson).toHaveBeenCalledTimes(16);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toEqual(ok(new Set(ids)));
    vi.useRealTimers();
  });

  it('404 以外の失敗は全体の失敗にする', async () => {
    vi.mocked(getJson).mockResolvedValue(err(new DiscordApiError(500, 'x')));
    const result = await fetchGuildMemberIds(env, GUILD, ['u0']);
    expect(result.success).toBe(false);
  });
});
