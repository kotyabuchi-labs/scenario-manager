import {
  type APIInteraction,
  ApplicationCommandOptionType,
  ApplicationCommandType,
  ButtonStyle,
  ComponentType,
  InteractionResponseType,
  InteractionType,
  MessageFlags,
} from 'discord-api-types/v10';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createChannelsIfEveryoneCanJoin } from '../../channels/service';
import { editOriginalResponse } from '../../discordApi';
import { routeInteraction } from '../../interactions';
import {
  fetchAppUserIdByDiscordId,
  fetchManagedSessions,
  fetchOwnTemplates,
} from '../channelsRepository';

import { waitUntil } from 'cloudflare:workers';
import { err, ok } from '@/types/result';

import type { DiscordBotEnv } from '../../env';

vi.mock('../../channels/service', () => ({
  createChannelsIfEveryoneCanJoin: vi.fn(),
}));
vi.mock('cloudflare:workers', () => ({ waitUntil: vi.fn() }));
vi.mock('../channelsRepository', () => ({
  fetchAppUserIdByDiscordId: vi.fn(),
  fetchManagedSessions: vi.fn(),
  fetchOwnTemplates: vi.fn(),
}));
vi.mock('../../discordApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../discordApi')>()),
  editOriginalResponse: vi.fn(),
}));

const env = {
  APP_BASE_URL: 'https://app.example.test',
} as DiscordBotEnv;
const SESSION = '01J00000000000000000000001';
const APP_USER = '01J00000000000000000000002';
const GUILD = '100000000000000001';
const DISCORD_USER = '300000000000000001';

const pending: Promise<unknown>[] = [];

const options = (session: string | null, template?: string) => [
  ...(session === null
    ? []
    : [
        {
          name: 'session',
          type: ApplicationCommandOptionType.String,
          value: session,
          focused: true,
        },
      ]),
  ...(template === undefined
    ? []
    : [
        {
          name: 'template',
          type: ApplicationCommandOptionType.String,
          value: template,
        },
      ]),
];

const command = (
  session: string | null = SESSION,
  template?: string,
  overrides: Record<string, unknown> = {},
) =>
  ({
    type: InteractionType.ApplicationCommand,
    token: 'token-1',
    guild_id: GUILD,
    member: { user: { id: DISCORD_USER }, permissions: '16' },
    data: {
      name: 'channels',
      type: ApplicationCommandType.ChatInput,
      options: options(session, template),
    },
    ...overrides,
  }) as unknown as APIInteraction;

const autocomplete = (query: string) =>
  ({
    type: InteractionType.ApplicationCommandAutocomplete,
    guild_id: GUILD,
    member: { user: { id: DISCORD_USER }, permissions: '16' },
    data: {
      name: 'channels',
      type: ApplicationCommandType.ChatInput,
      options: options(query),
    },
  }) as unknown as APIInteraction;

beforeEach(() => {
  vi.resetAllMocks();
  pending.length = 0;
  vi.mocked(waitUntil).mockImplementation((promise) => {
    pending.push(promise);
  });
  vi.mocked(fetchAppUserIdByDiscordId).mockResolvedValue(ok(APP_USER));
  vi.mocked(editOriginalResponse).mockResolvedValue(ok(undefined));
  vi.mocked(createChannelsIfEveryoneCanJoin).mockResolvedValue(
    ok({
      status: 'CREATED',
      created: {
        guildId: GUILD,
        categoryId: 'cat',
        templateName: '標準',
        channelUrl: `https://discord.com/channels/${GUILD}/general`,
        playerChannelCount: 3,
        pendingMembers: { notInGuild: [], notLinked: [], unchecked: [] },
      },
    }),
  );
});

describe('/channels', () => {
  it('遅延応答を返し、裏で作成して結果に置き換える', async () => {
    const response = await routeInteraction(command(), env);
    expect(response).toEqual({
      type: InteractionResponseType.DeferredChannelMessageWithSource,
      data: { flags: MessageFlags.Ephemeral },
    });
    await Promise.all(pending);
    expect(createChannelsIfEveryoneCanJoin).toHaveBeenCalledWith(env, {
      sessionId: SESSION,
      guildId: GUILD,
      templateId: null,
      appUserId: APP_USER,
    });
    expect(editOriginalResponse).toHaveBeenCalledWith(
      env,
      'token-1',
      expect.stringContaining(`https://discord.com/channels/${GUILD}/general`),
      [],
    );
  });

  it('既定のテンプレートと自分のテンプレートを指定できる', async () => {
    for (const templateId of ['simple', '01J00000000000000000000003']) {
      await routeInteraction(command(SESSION, templateId), env);
      await Promise.all(pending);
      expect(createChannelsIfEveryoneCanJoin).toHaveBeenLastCalledWith(
        env,
        expect.objectContaining({ templateId }),
      );
    }
  });

  it('不明なテンプレートは作成しない', async () => {
    const response = await routeInteraction(command(SESSION, 'unknown'), env);
    expect(pending).toHaveLength(0);
    expect(response).toMatchObject({
      type: InteractionResponseType.ChannelMessageWithSource,
    });
  });

  it('作成に失敗したら理由を返す', async () => {
    vi.mocked(createChannelsIfEveryoneCanJoin).mockResolvedValue(
      err({ code: 'FORBIDDEN', message: '主催者だけです。' }),
    );
    await routeInteraction(command(), env);
    await Promise.all(pending);
    expect(editOriginalResponse).toHaveBeenCalledWith(
      env,
      'token-1',
      '主催者だけです。',
      [],
    );
  });

  it(
    'Discord を連携していなければ、作成せずに、本人だけに見える返信でアプリ設定へ案内する',
    { meta: { criteria: ['auth.providers.bot-unlinked'] } },
    async () => {
      vi.mocked(fetchAppUserIdByDiscordId).mockResolvedValue(ok(null));
      const response = await routeInteraction(command(), env);
      await Promise.all(pending);
      expect(response).toMatchObject({
        data: { flags: MessageFlags.Ephemeral },
      });
      expect(createChannelsIfEveryoneCanJoin).not.toHaveBeenCalled();
      expect(editOriginalResponse).toHaveBeenCalledExactlyOnceWith(
        env,
        'token-1',
        'シナプレ管理くんのアカウントと連携していません。',
        [
          {
            type: ComponentType.ActionRow,
            components: [
              {
                type: ComponentType.Button,
                style: ButtonStyle.Link,
                label: 'アプリ設定を開く',
                url: 'https://app.example.test/settings#discord',
              },
            ],
          },
        ],
      );
    },
  );

  it('サーバー外では実行できない', async () => {
    const response = await routeInteraction(
      command(SESSION, undefined, { guild_id: undefined }),
      env,
    );
    expect(pending).toHaveLength(0);
    expect(response).toMatchObject({
      data: { content: expect.stringContaining('サーバー内') },
    });
  });
});

describe('/channels のオートコンプリート', () => {
  it('GM・作成者のセッションを候補に返す', async () => {
    vi.mocked(fetchManagedSessions).mockResolvedValue(
      ok([{ game_session_id: SESSION, session_name: '卓A' }]),
    );
    const response = await routeInteraction(autocomplete('卓'), env);
    expect(fetchManagedSessions).toHaveBeenCalledWith(env, APP_USER, '卓');
    expect(response).toEqual({
      type: InteractionResponseType.ApplicationCommandAutocompleteResult,
      data: { choices: [{ name: '卓A', value: SESSION }] },
    });
  });

  it('未連携なら連携の案内を候補に出す', async () => {
    vi.mocked(fetchAppUserIdByDiscordId).mockResolvedValue(ok(null));
    const response = await routeInteraction(autocomplete(''), env);
    expect(fetchManagedSessions).not.toHaveBeenCalled();
    expect(response).toMatchObject({
      data: {
        choices: [
          {
            name: 'シナプレ管理くんのアカウントと連携していません（実行すると案内が出ます）',
          },
        ],
      },
    });
  });

  const TEMPLATE = '01J00000000000000000000003';
  /** テンプレートの欄に入力しているときの候補の名前と値 */
  const completeTemplate = async (query: string) => {
    const response = await routeInteraction(
      {
        ...autocomplete(''),
        data: {
          name: 'channels',
          type: ApplicationCommandType.ChatInput,
          options: [
            {
              name: 'session',
              type: ApplicationCommandOptionType.String,
              value: SESSION,
            },
            {
              name: 'template',
              type: ApplicationCommandOptionType.String,
              value: query,
              focused: true,
            },
          ],
        },
      } as unknown as APIInteraction,
      env,
    );
    return response.type ===
      InteractionResponseType.ApplicationCommandAutocompleteResult
      ? (response.data.choices ?? []).map(({ name, value }) => [name, value])
      : [];
  };

  it(
    'テンプレートの候補に、既定の3種と自分のテンプレートを出し、入力した文字で絞り込む',
    { meta: { criteria: ['discord.channels.select.choices'] } },
    async () => {
      vi.mocked(fetchOwnTemplates).mockResolvedValue(
        ok([{ template_id: TEMPLATE, name: '秘匿HO用 Simple' }]),
      );
      expect(await completeTemplate('')).toEqual([
        ['標準（一般・共通情報・PC別・観戦・解説・VC2つ）', 'standard'],
        ['シンプル（一般・PC別・VC1つ）', 'simple'],
        ['テキストのみ（一般・共通情報・PC別）', 'text_only'],
        ['秘匿HO用 Simple', TEMPLATE],
      ]);
      expect(fetchOwnTemplates).toHaveBeenCalledWith(env, DISCORD_USER);
      expect(await completeTemplate('simple')).toEqual([
        ['秘匿HO用 Simple', TEMPLATE],
      ]);
      expect(await completeTemplate('標準')).toEqual([
        ['標準（一般・共通情報・PC別・観戦・解説・VC2つ）', 'standard'],
      ]);
    },
  );

  it('自分のテンプレートを読み込めなくても、既定の候補は出す', async () => {
    vi.mocked(fetchOwnTemplates).mockResolvedValue(err(new Error('db')));
    expect(await completeTemplate('')).toHaveLength(3);
  });
});
