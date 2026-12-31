import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runChannelMaintenance } from '../../channels/maintenance';
import worker from '../../index';
import { CHANNEL_MAINTENANCE_CRON } from '../../schedules';
import { COMMAND_DEFINITIONS } from '../definitions';

import type { DiscordBotEnv } from '../../env';

vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  WorkerEntrypoint: class {},
}));
vi.mock('../../channels/maintenance', () => ({
  runChannelMaintenance: vi.fn(),
}));

type JsonObject = { [key: string]: unknown };

const COMMANDS_URL =
  'https://discord.com/api/v10/applications/200000000000000001/commands';
const env = {
  DISCORD_APPLICATION_ID: '200000000000000001',
  DISCORD_BOT_TOKEN: 'bot-token',
} as DiscordBotEnv;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Discord は、書かれていない項目に既定値を足し、既定値の false は省いて返す */
const asReturned = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(asReturned);
  if (!isObject(value)) return value;
  return {
    ...('description' in value && {
      name_localizations: null,
      description_localizations: null,
    }),
    ...Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== false)
        .map(([key, item]) => [key, asReturned(item)]),
    ),
  };
};

/** 登録されているコマンドを覚えておく、偽の Discord */
const discord = {
  registered: [] as unknown[],
  writes: 0,
  failNext: null as { method: string; respond: () => Response } | null,
};

const register = (commands: unknown[]) => {
  discord.registered = commands
    .map((command, index) => ({
      id: `30000000000000000${index}`,
      application_id: env.DISCORD_APPLICATION_ID,
      version: '400000000000000001',
      dm_permission: false,
      nsfw: false,
      integration_types: [0],
      ...(asReturned(command) as JsonObject),
    }))
    .toReversed();
};

const runMaintenanceCron = () =>
  worker.scheduled(
    {
      cron: CHANNEL_MAINTENANCE_CRON,
      scheduledTime: Date.now(),
      noRetry: () => {},
    },
    env,
  );

/** 末端の値を1つずつ、別の値に変えたものを返す */
const variantsOf = (value: unknown): unknown[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      variantsOf(item).map((variant) => value.with(index, variant)),
    );
  }
  if (isObject(value)) {
    return Object.entries(value).flatMap(([key, item]) =>
      variantsOf(item).map((variant) => ({ ...value, [key]: variant })),
    );
  }
  if (typeof value === 'boolean') return [!value];
  return [typeof value === 'number' ? value + 1 : `${value}1`];
};

beforeEach(() => {
  discord.writes = 0;
  discord.failNext = null;
  register([]);
  vi.mocked(runChannelMaintenance).mockReset();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    expect(String(input)).toBe(COMMANDS_URL);
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      'Bot bot-token',
    );
    const method = init?.method ?? 'GET';
    if (discord.failNext?.method === method) {
      const { respond } = discord.failNext;
      discord.failNext = null;
      return respond();
    }
    if (method === 'PUT') {
      discord.writes += 1;
      register(JSON.parse(String(init?.body)));
    }
    return Response.json(discord.registered);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('コマンドの登録', () => {
  it(
    '登録されている内容が、どの項目でも Bot の定義と違えば、次の定期処理で定義どおりに登録する',
    { meta: { criteria: ['discord.commands.sync#changed'] } },
    async () => {
      register(COMMAND_DEFINITIONS);
      const expected = discord.registered;
      const outdated = [
        [],
        COMMAND_DEFINITIONS.slice(1),
        [...COMMAND_DEFINITIONS, { name: 'old', description: '使わない' }],
        ...variantsOf(COMMAND_DEFINITIONS),
      ];
      for (const [index, commands] of outdated.entries()) {
        register(commands as unknown[]);
        await runMaintenanceCron();
        expect(discord.writes, JSON.stringify(commands)).toBe(index + 1);
        expect(discord.registered).toEqual(expected);
      }
    },
  );

  it(
    '登録されている内容が Bot の定義と同じなら、定期処理が何度動いても登録し直さない',
    { meta: { criteria: ['discord.commands.sync#unchanged'] } },
    async () => {
      register(COMMAND_DEFINITIONS);
      await runMaintenanceCron();
      await runMaintenanceCron();
      expect(discord.writes).toBe(0);
    },
  );

  it(
    '確認か登録に失敗しても、チャンネルの定期処理は行い、次の回で登録する',
    { meta: { criteria: ['discord.commands.sync-failure'] } },
    async () => {
      const unavailable = () =>
        Response.json({ message: 'down' }, { status: 503 });
      const disconnected = () => {
        throw new TypeError('通信断');
      };
      for (const failure of [
        { method: 'GET', respond: unavailable },
        { method: 'GET', respond: disconnected },
        { method: 'GET', respond: () => Response.json({}) },
        { method: 'PUT', respond: unavailable },
        { method: 'PUT', respond: disconnected },
      ]) {
        register([]);
        discord.writes = 0;
        vi.mocked(runChannelMaintenance).mockClear();
        discord.failNext = failure;

        await runMaintenanceCron();
        expect(runChannelMaintenance).toHaveBeenCalledOnce();
        expect(discord.writes).toBe(0);

        await runMaintenanceCron();
        expect(discord.writes).toBe(1);
      }
    },
  );

  it('チャンネルの定期処理が例外で止まっても、登録する', async () => {
    vi.mocked(runChannelMaintenance).mockRejectedValue(new Error('失敗'));
    await runMaintenanceCron();
    expect(discord.writes).toBe(1);
  });
});
