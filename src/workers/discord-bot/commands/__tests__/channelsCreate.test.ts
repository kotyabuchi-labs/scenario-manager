import {
  type APIInteraction,
  ApplicationCommandOptionType,
  ApplicationCommandType,
  InteractionType,
} from 'discord-api-types/v10';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routeInteraction } from '../../interactions';

import { waitUntil } from 'cloudflare:workers';

import type { DiscordBotEnv } from '../../env';

vi.mock('cloudflare:workers', () => ({ waitUntil: vi.fn() }));
// 外部への呼び出しを DB の分も数えるため、本物のクライアントを使う。通信は fetch の代わりがすべて受ける
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

const env = {
  DISCORD_APPLICATION_ID: '200000000000000001',
  DISCORD_BOT_TOKEN: 'token',
  SUPABASE_URL: 'https://db.example.test',
  SUPABASE_SERVICE_ROLE_KEY: 'key',
} as DiscordBotEnv;
/** Workers の無料プランで、1回の処理が外部を呼べる回数 */
const SUBREQUEST_LIMIT = 50;
const SESSION = '01J00000000000000000000001';
const GM = '01J00000000000000000000002';
const TEMPLATE = '01J00000000000000000000003';
const GUILD = '100000000000000001';
const GM_DISCORD = '300000000000000099';
const PLAYERS = Array.from({ length: 8 }, (_, index) => ({
  user_id: `01J0000000000000000000010${index}`,
  discord_account_id: `30000000000000000${index}`,
}));
const SPECTATORS = Array.from({ length: 4 }, (_, index) => ({
  user_id: `01J0000000000000000000020${index}`,
  discord_account_id: `30000000000000001${index}`,
}));

/** 8人のセッションで、作れる上限の25個になるテンプレート */
const LARGEST_TEMPLATE = [
  ...['PC', 'HO', '個別'].map((name) => ({
    name,
    kind: 'text',
    audience: 'per_player',
    readOnly: false,
    slots: [],
  })),
  {
    name: '一般',
    kind: 'text',
    audience: 'players',
    readOnly: false,
    slots: [],
  },
];

type Call = { method: string; url: URL; body: string };
type Handler = (call: Call) => Response | null;

let calls: Call[];
let replies: string[];
let createdNames: string[];
/** セッションに選ばれている構成。標準なら null */
let sessionTemplate: unknown;

const memberRow = (type: string) => (user: { user_id: string }) => ({
  user_id: user.user_id,
  participant_type: type,
  approved_at: '2026-12-01T00:00:00Z',
  created_at: '2026-12-01T00:00:00Z',
  session_player_slots: null,
});

/** 利用者のテンプレートの内容。null なら見つからない */
const respondDb = (
  { method, url }: Call,
  templateChannels: unknown,
): Response => {
  const table = url.pathname.split('/').at(-1);
  if (method === 'POST') return new Response(null, { status: 201 });
  if (method === 'PATCH') return Response.json([{ session_id: SESSION }]);
  if (method === 'DELETE') return new Response(null, { status: 204 });
  if (table === 'game_sessions') {
    return Response.json([
      {
        game_session_id: SESSION,
        session_name: '卓A',
        session_phase: 'RECRUITING',
        schedule_phase: 'CONFIRMED',
        manager_ids: [GM],
        created_by_id: GM,
        max_participant_count: 8,
        remaining_seat_count: 0,
        game_schedule_time_blocks: [{ start_at: '2026-12-19T11:00:00Z' }],
        session_channel_templates: sessionTemplate,
      },
    ]);
  }
  if (table === 'session_participants') {
    return Response.json([
      ...PLAYERS.map(memberRow('PLAYER')),
      ...SPECTATORS.map(memberRow('SPECTATOR')),
    ]);
  }
  return Response.json(
    url.searchParams.get('select')?.includes('discord_channel_templates')
      ? [
          {
            discord_account_id: GM_DISCORD,
            discord_channel_templates:
              templateChannels === null
                ? []
                : [{ name: '自分の構成', channels: templateChannels }],
          },
        ]
      : [
          { user_id: GM, discord_account_id: GM_DISCORD },
          ...PLAYERS,
          ...SPECTATORS,
        ],
  );
};

const respondDiscord = ({ method, url, body }: Call): Response => {
  if (method === 'PATCH') {
    replies.push(JSON.parse(body).content);
    return Response.json({});
  }
  if (method === 'POST') {
    createdNames.push(JSON.parse(body).name);
    return Response.json({ id: `5000000000000000${createdNames.length + 10}` });
  }
  if (url.pathname.includes('/members/')) return Response.json({ roles: [] });
  return url.pathname.endsWith('/channels')
    ? Response.json([])
    : Response.json({ id: GUILD, name: '鯖', owner_id: GM_DISCORD, roles: [] });
};

/** 外部への呼び出しを数えながら /channels を実行する。handler が返した応答は、ふつうの応答の代わりになる */
const run = async (
  template: string | undefined,
  templateChannels: unknown,
  handler: Handler = () => null,
) => {
  vi.stubGlobal(
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      const request = new Request(input, init);
      const call = {
        method: request.method,
        url: new URL(request.url),
        body: await request.text(),
      };
      calls.push(call);
      return (
        handler(call) ??
        (call.url.origin === env.SUPABASE_URL
          ? respondDb(call, templateChannels)
          : respondDiscord(call))
      );
    },
  );
  await routeInteraction(
    {
      type: InteractionType.ApplicationCommand,
      token: 'token-1',
      guild_id: GUILD,
      member: { user: { id: GM_DISCORD }, permissions: '16' },
      data: {
        name: 'channels',
        type: ApplicationCommandType.ChatInput,
        options: Object.entries({ session: SESSION, template }).flatMap(
          ([name, value]) =>
            value === undefined
              ? []
              : [{ name, type: ApplicationCommandOptionType.String, value }],
        ),
      },
    } as unknown as APIInteraction,
    env,
  );
  await vi.mocked(waitUntil).mock.lastCall?.[0];
};

beforeEach(() => {
  calls = [];
  replies = [];
  createdNames = [];
  sessionTemplate = null;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('/channels での作成', () => {
  it(
    '25個のチャンネルと12人の参加者でも、作成と返信が外部への呼び出しの上限に収まる',
    { meta: { criteria: ['discord.channels.limit.max-size'] } },
    async () => {
      await run(TEMPLATE, LARGEST_TEMPLATE);
      // カテゴリと25個のチャンネル
      expect(createdNames).toHaveLength(26);
      expect(replies).toEqual([
        expect.stringContaining('チャンネルを作成しました'),
      ]);
      expect(calls.length).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
    },
  );

  it('古い記録を取り直して作り、最後の記録に失敗しても、片付けの記録と返信まで上限に収まる', async () => {
    await run(TEMPLATE, LARGEST_TEMPLATE, ({ method, url, body }) => {
      if (method === 'PATCH' && body.includes('"is_ready":true')) {
        return Response.json({ message: 'down' }, { status: 500 });
      }
      if (!url.pathname.endsWith('/session_discord_channels')) return null;
      if (method === 'POST') {
        return Response.json({ code: '23505', message: '' }, { status: 409 });
      }
      return method === 'GET'
        ? Response.json([
            {
              session_id: SESSION,
              is_ready: false,
              created_at: '2026-12-01T00:00:00Z',
              category_id: null,
              category_name: null,
            },
          ])
        : null;
    });
    expect(createdNames).toHaveLength(26);
    expect(replies).toEqual([expect.stringContaining('時間をおいて')]);
    expect(calls.length).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
  });

  it('テンプレートを選ばず、セッションの構成も選ばれていなければ、標準の構成で作る', async () => {
    await run(undefined, null);
    expect(createdNames).toEqual([
      '[12/19]卓A',
      '一般',
      '共通情報',
      ...PLAYERS.map((_, index) => `PC${index + 1}`),
      '観戦',
      '解説',
      '全体会議',
      '密談場所1',
    ]);
  });

  it(
    '使ったテンプレートの名前を返信する',
    { meta: { criteria: ['sessions.channel-template.discord.reply-name'] } },
    async () => {
      await run(undefined, null);
      expect(replies.at(-1)).toContain('テンプレート: 標準\n');

      await run(TEMPLATE, LARGEST_TEMPLATE);
      expect(replies.at(-1)).toContain('テンプレート: 自分の構成\n');

      sessionTemplate = {
        preset_id: null,
        template_id: TEMPLATE,
        discord_channel_templates: {
          name: 'ほかの主催者の構成',
          channels: LARGEST_TEMPLATE,
        },
      };
      await run(undefined, null);
      expect(replies.at(-1)).toContain('テンプレート: ほかの主催者の構成\n');
    },
  );

  it(
    'セッションに選ばれている構成を読み込めなければ、標準の構成で代わりに作らず、時間をおくように促す',
    { meta: { criteria: ['sessions.channel-template.error.no-fallback'] } },
    async () => {
      await run(undefined, null, ({ url }) =>
        url.searchParams.get('select')?.includes('session_channel_templates')
          ? Response.json({ message: 'down' }, { status: 500 })
          : null,
      );
      expect(createdNames).toEqual([]);
      expect(replies).toEqual([
        'Discord またはサーバーと通信できませんでした。時間をおいてもう一度お試しください。',
      ]);
    },
  );

  it(
    '候補を選んだあとに消されたテンプレートでは作らず、選び直しを促す',
    { meta: { criteria: ['discord.channels.select.unavailable'] } },
    async () => {
      await run(TEMPLATE, null);
      expect(createdNames).toEqual([]);
      expect(replies).toEqual([
        'テンプレートが見つかりません。テンプレートを選び直してください。',
      ]);
    },
  );

  it(
    'テンプレートを読み込めなければ、標準の構成で代わりに作らず、時間をおくように促す',
    { meta: { criteria: ['discord.channels.error.template-load'] } },
    async () => {
      await run(TEMPLATE, LARGEST_TEMPLATE, ({ url }) =>
        url.searchParams.get('select')?.includes('discord_channel_templates')
          ? Response.json({ message: 'down' }, { status: 500 })
          : null,
      );
      expect(createdNames).toEqual([]);
      expect(replies).toEqual([
        'Discord またはサーバーと通信できませんでした。時間をおいてもう一度お試しください。',
      ]);
    },
  );

  it(
    'Bot の権限が足りなければ、付ける権限の名前を返信する',
    { meta: { criteria: ['discord.channels.error.bot-permissions'] } },
    async () => {
      await run(TEMPLATE, LARGEST_TEMPLATE, ({ method, url }) =>
        method === 'POST' && url.origin !== env.SUPABASE_URL
          ? Response.json({ code: 50013 }, { status: 403 })
          : null,
      );
      const reply = replies.join();
      for (const permission of [
        'チャンネルを見る',
        'メッセージを送信',
        'スレッドでメッセージを送信',
        '公開スレッドの作成',
        '非公開スレッドの作成',
        'メッセージ履歴を読む',
        '接続',
        '発言',
        '動画',
        'チャンネルの管理',
        'ロールの管理',
      ]) {
        expect(reply).toContain(`「${permission}」`);
      }
    },
  );
});
