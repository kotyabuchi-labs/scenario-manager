import { isNil } from 'ramda';
import { vi } from 'vitest';
import { z } from 'zod';

import { readIntegrationConnection } from './integrationFixture';
import { toSnowflake } from './snowflake';
import { testVapidKeys } from './vapidKeys';

import type { DiscordBotEnv } from '@/workers/discord-bot/env';

/** Bot が送るリクエスト1件。db は専用 DB の REST、discord は Discord API、push はプッシュ通知の配信サービス */
type BotRequest = {
  service: 'db' | 'discord' | 'push';
  method: string;
  /** db は「/テーブル名?条件」、discord は「/api/v10」より後ろ、push は届け先の URL のホストより後ろ */
  path: string;
  body: string;
};
/**
 * fail: 相手に届かず 500 が返る。lose-response: 相手は処理を終えたが応答が届かない。
 * cut-off: Bot の処理がそこで打ち切られ、相手にも届かず、先へ進まない
 */
type BotRequestFault = 'fail' | 'lose-response' | 'cut-off';

type GuildChannel = {
  id: string;
  name: string;
  parent_id: string | null;
  /** 作るときに付けられた権限。付けずに作ったチャンネルには無い */
  permission_overwrites?: z.infer<typeof overwriteSchema>[] | undefined;
};

/** 偽のサーバー。載せていないユーザーは参加していない */
type FakeGuild = {
  name: string;
  /** ロールの ID と、そのロールのサーバー全体の権限 */
  roles: Record<string, bigint>;
  /** 参加している Discord ユーザー（Bot も）と、持っているロール */
  members: Record<string, string[]>;
};

const overwriteSchema = z.object({
  id: z.string(),
  allow: z.string().default('0'),
  deny: z.string().default('0'),
});

const createChannelSchema = z.object({
  name: z.string(),
  parent_id: z.string().nullable().default(null),
  permission_overwrites: z.array(overwriteSchema).optional(),
});
const openDmSchema = z.object({ recipient_id: z.string() });
const commandReplySchema = z.object({
  content: z.string(),
  components: z
    .array(
      z.object({
        components: z.array(
          z.object({ label: z.string(), custom_id: z.string() }),
        ),
      }),
    )
    .default([]),
});
type CommandReply = z.infer<typeof commandReplySchema>;

const DISCORD_API = 'https://discord.com/api/v10';
/** 偽の配信サービス。テストの届け先は、この下の URL にする */
export const PUSH_SERVICE = 'https://push.example.test';

const json = (value: unknown, status = 200): Response =>
  Response.json(value, { status });
const unknownChannel = () =>
  json({ message: 'Unknown Channel', code: 10003 }, 404);

/**
 * Bot の通信を受ける。DB への通信は専用 DB にそのまま通し、Discord と、プッシュ通知の配信サービスを、
 * 受け取ったものを覚えておく偽物に置き換える。どれも fault で失敗させられる。
 */
export const installDiscordBotNetwork = (options: {
  /** 偽のサーバーの持ち主（すべての権限を持つ） */
  guildOwnerDiscordId: string;
  /** Discord 側の現在時刻。作ったチャンネルの ID に入る */
  now: Date;
  /** Bot が作る前からサーバーにあるチャンネル */
  existingChannels?: GuildChannel[];
  /** サーバーの ID ごとの様子。省くと、どのサーバーにも全員が参加し、持ち主だけが権限を持つ */
  guilds?: Record<string, FakeGuild>;
}) => {
  const connection = readIntegrationConnection();
  const databaseUrl = `${connection.manifest.apiUrl}/rest/v1`;
  const originalFetch = globalThis.fetch;
  const channels = new Map(
    options.existingChannels?.map((channel) => [channel.id, channel]),
  );
  const deliveredTo: string[] = [];
  /** 開いた DM。偽の Discord では、相手の ID をそのまま DM の ID にする */
  const openedDms = new Set<string>();
  const replies: CommandReply[] = [];
  /** 配信サービスが受け取ったプッシュ通知。body は暗号化されたまま */
  const pushed: { endpoint: string; body: Uint8Array }[] = [];
  let statusOfPush: (endpoint: string) => number = () => 201;
  let commands: unknown = [];
  let sequence = 0;
  let fault: ((request: BotRequest) => BotRequestFault | null) | null = null;

  const respondAsDiscord = ({ method, path, body }: BotRequest): Response => {
    const [resource, id, child, childId] = path.slice(1).split('/');
    if (resource === 'applications' && child === 'commands') {
      if (method === 'PUT') commands = JSON.parse(body);
      return json(commands);
    }
    if (method === 'GET' && resource === 'guilds') {
      if (child === 'channels') return json([...channels.values()]);
      if (!isNil(options.guilds)) {
        const guild = options.guilds[id ?? ''];
        if (isNil(guild)) return json({ message: 'Unknown Guild' }, 404);
        if (child === 'members') {
          const roles = guild.members[childId ?? ''];
          return isNil(roles)
            ? json({ message: 'Unknown Member' }, 404)
            : json({ roles });
        }
        return json({
          name: guild.name,
          owner_id: options.guildOwnerDiscordId,
          roles: Object.entries(guild.roles).map(([roleId, permissions]) => ({
            id: roleId,
            permissions: permissions.toString(),
          })),
        });
      }
      if (child === 'members') return json({ roles: [] });
      return json({
        name: 'E2E サーバー',
        owner_id: options.guildOwnerDiscordId,
        roles: [],
      });
    }
    if (method === 'POST' && resource === 'guilds' && child === 'channels') {
      const created = createChannelSchema.parse(JSON.parse(body));
      sequence += 1;
      const channel = {
        id: toSnowflake(options.now, sequence),
        ...created,
      };
      channels.set(channel.id, channel);
      return json(channel);
    }
    if (method === 'POST' && path === '/users/@me/channels') {
      const { recipient_id } = openDmSchema.parse(JSON.parse(body));
      openedDms.add(recipient_id);
      return json({ id: recipient_id });
    }
    if (method === 'POST' && resource === 'channels' && child === 'messages') {
      if (isNil(id) || !(openedDms.has(id) || channels.has(id))) {
        return unknownChannel();
      }
      deliveredTo.push(id);
      return json({});
    }
    if (method === 'DELETE' && resource === 'channels' && !isNil(id)) {
      if (child === 'permissions') {
        const channel = channels.get(id);
        if (isNil(channel)) return unknownChannel();
        channels.set(id, {
          ...channel,
          permission_overwrites: channel.permission_overwrites?.filter(
            (overwrite) => overwrite.id !== childId,
          ),
        });
        return json({});
      }
      return channels.delete(id) ? json({}) : unknownChannel();
    }
    if (method === 'PATCH' && resource === 'webhooks') {
      replies.push(commandReplySchema.parse(JSON.parse(body)));
      return json({});
    }
    throw new Error(`偽の Discord が知らない操作です: ${method} ${path}`);
  };

  const respondAsPushService = async (endpoint: string, init?: RequestInit) => {
    const body = await new Request(endpoint, init).bytes();
    const status = statusOfPush(endpoint);
    if (status === 201) pushed.push({ endpoint, body });
    return new Response(null, { status });
  };

  const spy = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      const base = [DISCORD_API, databaseUrl, PUSH_SERVICE].find((prefix) =>
        url.startsWith(prefix),
      );
      if (isNil(base)) return originalFetch(input, init);
      const service =
        base === DISCORD_API ? 'discord' : base === databaseUrl ? 'db' : 'push';
      const request: BotRequest = {
        service,
        method: init?.method ?? 'GET',
        path: url.slice(base.length),
        body: typeof init?.body === 'string' ? init.body : '',
      };
      const failure = fault?.(request) ?? null;
      if (failure === 'cut-off') return new Promise<never>(() => {});
      if (failure === 'fail') return json({ message: 'E2E の失敗' }, 500);
      const respond = {
        discord: () => respondAsDiscord(request),
        push: () => respondAsPushService(url, init),
        db: () => originalFetch(input, init),
      }[service];
      const response = await respond();
      if (failure === 'lose-response') {
        throw new TypeError('E2E の通信断');
      }
      return response;
    });

  const env: DiscordBotEnv = {
    DISCORD_BOT_TOKEN: 'e2e-bot-token',
    DISCORD_PUBLIC_KEY: '',
    DISCORD_APPLICATION_ID: '200000000000000001',
    SUPABASE_URL: connection.manifest.apiUrl,
    SUPABASE_SERVICE_ROLE_KEY: connection.serviceRoleKey,
    APP_BASE_URL: 'https://e2e.example',
    VAPID_PRIVATE_KEY: testVapidKeys.privateKey,
  };
  return {
    env,
    /** Discord に残っているチャンネル（カテゴリを含む） */
    channels: () => [...channels.values()],
    /** 前に呼んでから DM が届いた Discord ユーザー */
    takeDelivered: () => deliveredTo.splice(0).toSorted(),
    /** 前に呼んでから、コマンドの返信を書き換えた内容 */
    takeReplies: () => replies.splice(0),
    /** 前に呼んでから、配信サービスが受け取ったプッシュ通知 */
    takePushed: () => pushed.splice(0),
    /** 以降のプッシュ通知に、配信サービスが届け先ごとに返す応答 */
    respondToPush: (next: (endpoint: string) => number) => {
      statusOfPush = next;
    },
    /** operation の間だけ、当てはまるリクエストを失敗させる */
    withFault: async <T>(
      next: (request: BotRequest) => BotRequestFault | null,
      operation: () => Promise<T>,
    ): Promise<T> => {
      fault = next;
      try {
        return await operation();
      } finally {
        fault = null;
      }
    },
    restore: () => spy.mockRestore(),
  };
};

/** 現在時刻を now に止めて Bot を動かす。Bot は時刻を自分で読むため、時計のほうを動かす */
export const runBotAt = async <T>(
  now: Date,
  operation: () => Promise<T>,
): Promise<T> => {
  vi.useFakeTimers({ toFake: ['Date'], now });
  try {
    return await operation();
  } finally {
    vi.useRealTimers();
  }
};
