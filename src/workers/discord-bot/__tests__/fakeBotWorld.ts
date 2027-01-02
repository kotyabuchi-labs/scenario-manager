import { isNil } from 'ramda';
import { vi } from 'vitest';

import type { DiscordBotEnv } from '../env';

/** Workers の無料プランで、1回の処理が外部を呼べる回数 */
export const SUBREQUEST_LIMIT = 50;

type Row = Record<string, unknown>;
type Call = {
  service: 'db' | 'discord';
  method: string;
  url: URL;
  /** db はテーブル名（関数なら rpc/関数名）、discord は「/api/v10」より後ろ */
  path: string;
  body: string;
};
type DiscordChannel = {
  id: string;
  name: string;
  parent_id: string | null;
  last_message_id?: string;
};

const DB_URL = 'https://db.example.test';
const DISCORD_PREFIX = '/api/v10';

export const env: DiscordBotEnv = {
  DISCORD_APPLICATION_ID: '200000000000000001',
  DISCORD_BOT_TOKEN: 'token',
  DISCORD_PUBLIC_KEY: '',
  SUPABASE_URL: DB_URL,
  SUPABASE_SERVICE_ROLE_KEY: 'key',
  APP_BASE_URL: 'https://app.example.test',
  VAPID_PRIVATE_KEY: 'vapid-private-key',
};

/** PostgREST の条件1つに合うか。Bot が使う書き方だけを知っていて、知らないものは失敗させる */
const matches = (value: unknown, condition: string): boolean => {
  const [operator, ...rest] = condition.split('.');
  const operand = rest.join('.');
  switch (operator) {
    case 'eq':
      return !isNil(value) && String(value) === operand;
    case 'is':
      return operand === 'null' && isNil(value);
    case 'gt':
      return !isNil(value) && String(value) > operand;
    case 'lte':
      return !isNil(value) && new Date(String(value)) <= new Date(operand);
    case 'in':
      return operand.slice(1, -1).split(',').includes(String(value));
    case 'cs':
      return (
        Array.isArray(value) &&
        operand
          .slice(1, -1)
          .split(',')
          .every((item) => value.includes(item))
      );
    case 'ilike':
      return String(value)
        .toLowerCase()
        .includes(operand.replaceAll('%', '').toLowerCase());
    case 'not':
      return !matches(value, operand);
    default:
      throw new Error(`偽の DB が知らない条件です: ${condition}`);
  }
};
const NOT_CONDITIONS = ['select', 'order', 'limit'];

/** 条件に合う行か。埋め込んだ表への条件は、!inner を付けたときだけ行を絞る */
const matchesQuery = (row: Row, params: URLSearchParams): boolean =>
  [...params].every(([key, condition]) => {
    if (NOT_CONDITIONS.includes(key)) return true;
    const [table = '', column] = key.split('.');
    if (isNil(column)) return matches(row[key], condition);
    if (!params.get('select')?.includes(`${table}!inner`)) return true;
    const embedded = row[table];
    return (
      typeof embedded === 'object' &&
      !isNil(embedded) &&
      matches(new Map(Object.entries(embedded)).get(column), condition)
    );
  });

/**
 * 偽の DB と Discord。DB は条件に合う行だけを返し、更新と削除を覚える。
 * Discord は、残っているチャンネルを覚える。handler が応答を返した呼び出しは、処理せずその応答を返す
 */
export const installFakeBotWorld = (initial: {
  tables: Record<string, Row[]>;
  /** サーバーごとのチャンネル */
  guilds?: Record<string, DiscordChannel[]>;
  /** どのサーバーにも参加していない Discord ユーザー。途中で外すと参加したことになる */
  absentUsers?: Set<string>;
  /** DB の関数。失敗はエラーコードを返す */
  functions?: Record<string, (args: Row) => string | null>;
}) => {
  const tables = initial.tables;
  const guilds = new Map(
    Object.entries(initial.guilds ?? {}).map(([id, channels]) => [
      id,
      new Map(channels.map((channel) => [channel.id, channel])),
    ]),
  );
  const isAbsent = (id = '') => initial.absentUsers?.has(id) ?? false;
  const calls: Call[] = [];
  const replies: Row[] = [];
  let sequence = 0;
  let handler: (call: Call) => Response | null = () => null;

  const respondAsDb = ({ method, url, path, body }: Call): Response => {
    const run = initial.functions?.[path.replace('rpc/', '')];
    if (!isNil(run)) {
      const code = run(JSON.parse(body));
      return isNil(code)
        ? new Response(null, { status: 204 })
        : Response.json({ code, message: code }, { status: 400 });
    }
    // プッシュ通知の予定は、いつも無いことにする（送信は push/ のテストで確かめる）
    if (path === 'rpc/count_pending_push_deliveries') return Response.json(0);
    const rows = tables[path] ?? [];
    if (method === 'POST') {
      const row: Row = JSON.parse(body);
      if (rows.some(({ session_id }) => session_id === row.session_id)) {
        return Response.json({ code: '23505', message: '' }, { status: 409 });
      }
      tables[path] = [...rows, row];
      return new Response(null, { status: 201 });
    }
    const found = rows.filter((row) => matchesQuery(row, url.searchParams));
    if (method === 'PATCH') {
      for (const row of found) Object.assign(row, JSON.parse(body));
    }
    if (method === 'DELETE') {
      tables[path] = rows.filter((row) => !found.includes(row));
    }
    const [orderBy, direction] =
      url.searchParams.get('order')?.split('.') ?? [];
    const sorted = isNil(orderBy)
      ? found
      : found.toSorted((a, b) =>
          String(a[orderBy] ?? '').localeCompare(String(b[orderBy] ?? '')),
        );
    if (direction === 'desc') sorted.reverse();
    return Response.json(
      sorted.slice(0, Number(url.searchParams.get('limit') ?? sorted.length)),
      { headers: { 'content-range': `*/${sorted.length}` } },
    );
  };

  const respondAsDiscord = ({ method, path, body }: Call): Response => {
    const [resource, id = '', child, childId] = path.slice(1).split('/');
    const parsed: Row = body === '' ? {} : JSON.parse(body);
    if (resource === 'webhooks') {
      replies.push(parsed);
      return Response.json({});
    }
    if (resource === 'guilds') {
      const channels = guilds.get(id);
      if (child === 'members') {
        return isAbsent(childId)
          ? Response.json({ code: 10007 }, { status: 404 })
          : Response.json({ roles: [] });
      }
      if (isNil(channels))
        return Response.json({ code: 10004 }, { status: 404 });
      if (child !== 'channels') {
        const admin = { id, permissions: '8' };
        return Response.json({ name: '鯖', owner_id: '', roles: [admin] });
      }
      if (method === 'GET') return Response.json([...channels.values()]);
      sequence += 1;
      const created = {
        id: `9000000000000000${String(sequence).padStart(2, '0')}`,
        name: String(parsed.name),
        parent_id: isNil(parsed.parent_id) ? null : String(parsed.parent_id),
      };
      channels.set(created.id, created);
      return Response.json(created);
    }
    if (resource === 'channels') {
      const guild = [...guilds.values()].find((channels) => channels.has(id));
      if (isNil(guild)) return Response.json({ code: 10003 }, { status: 404 });
      if (child === 'permissions' && method === 'PUT' && isAbsent(childId)) {
        return Response.json({ code: 10013 }, { status: 404 });
      }
      if (method === 'DELETE' && isNil(child)) guild.delete(id);
      return Response.json({});
    }
    return Response.json([]);
  };

  vi.stubGlobal(
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      const service = url.origin === DB_URL ? 'db' : 'discord';
      const call: Call = {
        service,
        method: request.method,
        url,
        path: url.pathname.slice(
          (service === 'db' ? '/rest/v1/' : DISCORD_PREFIX).length,
        ),
        body: await request.text(),
      };
      calls.push(call);
      return (
        handler(call) ??
        (service === 'db' ? respondAsDb(call) : respondAsDiscord(call))
      );
    },
  );

  return {
    calls,
    /** コマンドの返信を書き換えた内容 */
    replies,
    rows: (table: string) => tables[table] ?? [],
    channelIds: (guildId: string) => [...(guilds.get(guildId)?.keys() ?? [])],
    channelNames: (guildId: string) =>
      [...(guilds.get(guildId)?.values() ?? [])].map(({ name }) => name),
    /** 以降の呼び出しのうち、応答を返したものを、その応答に置き換える */
    intercept: (next: (call: Call) => Response | null) => {
      handler = next;
    },
  };
};

/** そのチャンネルの削除だけを失敗させる handler */
export const failDeletionOf =
  (ids: string[], status: number) =>
  ({ method, path }: Call) =>
    method === 'DELETE' && ids.some((id) => path === `/channels/${id}`)
      ? Response.json({ code: 0 }, { status })
      : null;

export type { Call, DiscordChannel, Row };
