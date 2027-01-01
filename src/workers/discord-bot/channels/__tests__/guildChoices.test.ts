import { PermissionFlagsBits } from 'discord-api-types/v10';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  env,
  installFakeBotWorld,
  SUBREQUEST_LIMIT,
} from '../../__tests__/fakeBotWorld';
import { log } from '../../__tests__/recordedLogger';
import { REQUIRED_BOT_PERMISSIONS } from '../access';
import { checkBotPermissions, listGuildChoices } from '../guildChoices';

// ページの続きの条件まで確かめるため、本物のクライアントを使う。通信は偽の世界がすべて受ける
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('../../__tests__/recordedLogger');
  return recordedLogger;
});

const USER = '300000000000000001';
const APP_USER = '01J00000000000000000000002';
const USER_ROLE = '400000000000000001';
const BOT_ROLE = '400000000000000002';

const guildIdOf = (index: number) => `1000000000000000${10 + index}`;

type FakeGuild = {
  name: string;
  userPermissions?: bigint;
  botPermissions?: bigint;
  /** 入れると、頼んだ人の参加の問い合わせが、この番号で失敗する */
  status?: number;
};

const install = (guilds: FakeGuild[], discordId: string | null = USER) => {
  const byId = new Map(guilds.map((guild, index) => [guildIdOf(index), guild]));
  const world = installFakeBotWorld({
    tables: {
      users: [{ user_id: APP_USER, discord_account_id: discordId }],
      // 順番は DB への問い合わせで決まるので、逆順に入れておく
      discord_guilds: [...byId.keys()]
        .toReversed()
        .map((guild_id) => ({ guild_id })),
    },
  });
  world.intercept(({ service, path }) => {
    const [, resource, guildId = '', child, memberId] = path.split('/');
    const guild = byId.get(guildId);
    if (service === 'db' || resource !== 'guilds' || !guild) return null;
    if (child === 'members' && memberId === env.DISCORD_APPLICATION_ID) {
      return Response.json({ roles: [BOT_ROLE] });
    }
    if (child === 'members') {
      return guild.status
        ? Response.json({}, { status: guild.status })
        : Response.json({ roles: [USER_ROLE] });
    }
    return Response.json({
      name: guild.name,
      owner_id: '',
      roles: [
        { id: USER_ROLE, permissions: String(guild.userPermissions ?? 0) },
        { id: BOT_ROLE, permissions: String(guild.botPermissions ?? 0) },
      ],
    });
  });
  return world;
};

beforeEach(() => {
  log.mockClear();
  return () => vi.unstubAllGlobals();
});

/** 1つの表の読み取りだけを失敗させる */
const failRead = (
  world: ReturnType<typeof installFakeBotWorld>,
  table: string,
) =>
  world.intercept(({ path }) =>
    path === table
      ? Response.json({ message: 'DB が応答しません' }, { status: 500 })
      : null,
  );

const MANAGE = PermissionFlagsBits.ManageChannels;
const guildsOf = (count: number): FakeGuild[] =>
  Array.from({ length: count }, (_, index) => ({ name: `卓${index}` }));

describe('listGuildChoices', () => {
  it('参加しているサーバーを、チャンネルの管理を持つかと合わせて返す', async () => {
    install([
      { name: '夜霧卓', userPermissions: MANAGE },
      { name: '見学の館' },
    ]);
    expect(await listGuildChoices(env, APP_USER, null)).toEqual({
      success: true,
      data: {
        guilds: [
          { guildId: guildIdOf(0), guildName: '夜霧卓', canManage: true },
          { guildId: guildIdOf(1), guildName: '見学の館', canManage: false },
        ],
        nextCursor: null,
        botInviteUrl: `https://discord.com/oauth2/authorize?client_id=${env.DISCORD_APPLICATION_ID}&scope=bot+applications.commands&permissions=378228772368`,
      },
    });
  });

  it('参加していないサーバーと、Bot が抜けたサーバーは返さない', async () => {
    install([
      { name: '他人の館', status: 404 },
      { name: '抜けた館', status: 403 },
      { name: '夜霧卓', userPermissions: MANAGE },
    ]);
    const result = await listGuildChoices(env, APP_USER, null);
    expect(result).toMatchObject({
      success: true,
      data: { guilds: [{ guildName: '夜霧卓' }] },
    });
    const answer = JSON.stringify(result);
    expect(answer).not.toContain('館');
    expect(answer).not.toContain(guildIdOf(0));
    expect(answer).not.toContain(guildIdOf(1));
  });

  it.each([
    429, 503,
  ])('1つでも確かめられないサーバーがあれば（%i）、名前を出さずに全体を失敗にする', async (status) => {
    install([
      { name: '夜霧卓', userPermissions: MANAGE },
      { name: '他人の館', status },
    ]);
    const result = await listGuildChoices(env, APP_USER, null);
    expect(result).toMatchObject({
      success: false,
      error: { code: 'UNAVAILABLE' },
    });
    expect(JSON.stringify(result)).not.toMatch(/夜霧卓|他人の館/);
  });

  it('21件目からは次のページで返し、1回の呼び出しを50回に収める', async () => {
    const world = install(guildsOf(21));
    const first = await listGuildChoices(env, APP_USER, null);
    expect(world.calls.length).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
    if (!first.success) throw new Error('取得できません');
    expect(first.data.guilds).toHaveLength(20);
    expect(first.data.nextCursor).toBe(guildIdOf(19));
    expect(
      await listGuildChoices(env, APP_USER, first.data.nextCursor),
    ).toMatchObject({
      success: true,
      data: { guilds: [{ guildName: '卓20' }], nextCursor: null },
    });
  });

  it('ちょうど20件なら、次のページを作らない', async () => {
    install(guildsOf(20));
    expect(await listGuildChoices(env, APP_USER, null)).toMatchObject({
      success: true,
      data: { nextCursor: null },
    });
  });

  it('Discord 未連携なら、サーバーに問い合わせずに知らせる', async () => {
    const world = install([{ name: '夜霧卓' }], null);
    expect(await listGuildChoices(env, APP_USER, null)).toMatchObject({
      success: false,
      error: { code: 'DISCORD_NOT_LINKED' },
    });
    expect(world.calls.map(({ service }) => service)).toEqual(['db', 'db']);
  });

  it('形の違う入力は受け付けない', async () => {
    const world = install([]);
    for (const [userId, cursor] of [
      ['x', null],
      [APP_USER, 'x'],
    ] as const) {
      expect(await listGuildChoices(env, userId, cursor)).toMatchObject({
        success: false,
        error: { code: 'INVALID_INPUT' },
      });
    }
    expect(world.calls).toEqual([]);
  });

  it(
    '失敗したら、操作と理由を記録に残し、Bot のトークンは残さない',
    { meta: { commonEvidence: ['bot-guild-choices-log'] } },
    async () => {
      install([{ name: '夜霧卓', status: 503 }]);
      await listGuildChoices(env, APP_USER, null);
      expect(log).toHaveBeenCalledExactlyOnceWith(
        expect.stringMatching(
          new RegExp(`作成先のサーバー.*${guildIdOf(0)}.*503`),
        ),
      );
      failRead(install([]), 'users');
      await listGuildChoices(env, APP_USER, null);
      expect(log).toHaveBeenCalledTimes(2);
      expect(log).toHaveBeenLastCalledWith(
        expect.stringMatching(
          new RegExp(`作成先のサーバー.*${APP_USER}.*応答しません`),
        ),
      );
      failRead(install([]), 'discord_guilds');
      await listGuildChoices(env, APP_USER, null);
      expect(log).toHaveBeenCalledTimes(3);
      expect(JSON.stringify(log.mock.calls)).not.toContain(
        env.DISCORD_BOT_TOKEN,
      );
    },
  );
});

describe('checkBotPermissions', () => {
  const ALL = REQUIRED_BOT_PERMISSIONS.reduce(
    (bits, { bit }) => bits | bit,
    BigInt(0),
  );
  const check = () => checkBotPermissions(env, APP_USER, guildIdOf(0));

  it('Bot に足りない権限の名前と、そのサーバーで権限を足す URL を返す', async () => {
    const world = install([
      {
        name: '夜霧卓',
        userPermissions: MANAGE,
        botPermissions: ALL & ~PermissionFlagsBits.Stream & ~MANAGE,
      },
    ]);
    expect(await check()).toEqual({
      success: true,
      data: {
        missing: ['動画', 'チャンネルの管理'],
        addPermissionsUrl: `https://discord.com/oauth2/authorize?client_id=${env.DISCORD_APPLICATION_ID}&scope=bot+applications.commands&permissions=378228772368&guild_id=${guildIdOf(0)}&disable_guild_select=true`,
      },
    });
    expect(world.calls).toHaveLength(4);
  });

  it.each([
    ['必要な権限がそろっている', ALL],
    ['Bot が管理者', PermissionFlagsBits.Administrator],
  ])('%sなら、足りない権限は無い', async (_name, botPermissions) => {
    install([{ name: '夜霧卓', userPermissions: MANAGE, botPermissions }]);
    expect(await check()).toMatchObject({
      success: true,
      data: { missing: [] },
    });
  });

  it.each([
    ['参加していない', { status: 404 }],
    ['Bot が抜けた', { status: 403 }],
    ['チャンネルの管理を持っていない', { userPermissions: BigInt(0) }],
  ])('%sサーバーなら、名前も権限も返さずに断る', async (_name, guild) => {
    install([{ name: '夜霧卓', ...guild }]);
    const result = await check();
    expect(result).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });
    expect(JSON.stringify(result)).not.toMatch(/夜霧卓|動画/);
  });

  it('Discord に確かめられなければ、断ったことにせず失敗を返す', async () => {
    install([{ name: '夜霧卓', status: 503 }]);
    expect(await check()).toMatchObject({
      success: false,
      error: { code: 'UNAVAILABLE' },
    });
  });

  it('Discord 未連携と、形の違う入力は受け付けない', async () => {
    install([{ name: '夜霧卓', userPermissions: MANAGE }], null);
    expect(await check()).toMatchObject({
      error: { code: 'DISCORD_NOT_LINKED' },
    });
    expect(await checkBotPermissions(env, APP_USER, '../x')).toMatchObject({
      error: { code: 'INVALID_INPUT' },
    });
  });

  it(
    '失敗したら、操作と理由を記録に残し、Bot のトークンは残さない',
    { meta: { commonEvidence: ['bot-permission-check-log'] } },
    async () => {
      install([{ name: '夜霧卓', status: 503 }]);
      await check();
      expect(log).toHaveBeenCalledExactlyOnceWith(
        expect.stringMatching(new RegExp(`Bot の権限.*${guildIdOf(0)}.*503`)),
      );
      failRead(install([]), 'users');
      await check();
      expect(log).toHaveBeenCalledTimes(2);
      expect(log).toHaveBeenLastCalledWith(
        expect.stringMatching(
          new RegExp(`Bot の権限.*${APP_USER}.*応答しません`),
        ),
      );
      expect(JSON.stringify(log.mock.calls)).not.toContain(
        env.DISCORD_BOT_TOKEN,
      );
    },
  );
});
