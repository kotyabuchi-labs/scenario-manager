import {
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { vi } from 'vitest';

import { isVotingOpen } from '@/app/(main)/feedback/helpers';

import type { FeedbackDeletion } from '@/app/(main)/(moderation)/feedback/deletions/interface';
import type {
  FeedbackDetail,
  FeedbackWithUser,
} from '@/app/(main)/feedback/interface';
import type { UserRole } from '@/context';
import type { Database } from '@/db/types';

type Row = Record<string, unknown>;
type Viewer = { userId: string; role: UserRole; nickname: string };
type Post = FeedbackWithUser &
  Partial<Pick<FeedbackDetail, 'comments' | 'statusHistory'>>;
type TableName =
  | 'feedbacks'
  | 'feedback_votes'
  | 'feedback_comments'
  | 'feedback_deletions';
type FeedbackDbState = {
  /** 閲覧者。null なら未ログイン */
  viewer: Viewer | null;
  tables: Record<TableName, Row[]>;
  /** 要求の一部を差し替える。`undefined` を返した要求は、下の DB の代わりが答える */
  respond?: (
    request: Request,
  ) => Response | undefined | Promise<Response | undefined>;
  /** 認証サーバーに問い合わせられない間、true を返す */
  isAuthDown?: () => boolean;
};

const DB_URL = 'https://supabase.example.test';
const EMPTY: FeedbackDbState = {
  viewer: null,
  tables: {
    feedbacks: [],
    feedback_votes: [],
    feedback_comments: [],
    feedback_deletions: [],
  },
};
let state = EMPTY;

const isTableName = (name: string): name is TableName => name in EMPTY.tables;

const toSnakeKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(toSnakeKeys);
  if (typeof value !== 'object' || isNil(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`),
      toSnakeKeys(item),
    ]),
  );
};

/** テストごとの投稿と閲覧者を入れる。投稿の hasVoted は、閲覧者の票として入れる。 */
export const seedFeedbackDb = ({
  posts,
  deletions = [],
  viewer,
  respond,
  isAuthDown,
}: { posts: Post[]; deletions?: FeedbackDeletion[] } & Pick<
  FeedbackDbState,
  'viewer' | 'respond' | 'isAuthDown'
>) => {
  state = {
    viewer,
    tables: {
      feedbacks: posts.map(
        ({ comments: _comments, hasVoted: _hasVoted, ...post }) =>
          toSnakeKeys({ statusHistory: [], ...post }) as Row,
      ),
      feedback_votes: posts.flatMap(({ feedbackId, hasVoted }) =>
        hasVoted && !isNil(viewer)
          ? [{ feedback_id: feedbackId, user_id: viewer.userId }]
          : [],
      ),
      feedback_comments: posts.flatMap(({ comments }) =>
        (comments ?? []).map((comment) => toSnakeKeys(comment) as Row),
      ),
      feedback_deletions: deletions.map(
        (deletion) => toSnakeKeys(deletion) as Row,
      ),
    },
    ...(isNil(respond) ? {} : { respond }),
    ...(isNil(isAuthDown) ? {} : { isAuthDown }),
  };
};

/** 画面を開いたまま、ログインの期限だけが切れた状態にする */
export const expireSession = () => {
  const { viewer } = state;
  state = { ...state, viewer: null };
  /** 同じ人がログインし直した状態に戻す */
  return () => {
    state = { ...state, viewer };
  };
};

/** 画面を開いたまま、すべての投稿の状態だけが変わった状態にする */
export const changePostStatus = (status: FeedbackDetail['status']) => {
  const { tables } = state;
  tables.feedbacks = tables.feedbacks.map((post) => ({ ...post, status }));
};

/** 件数だけの照会（行を求めない `.limit(0)`）か */
export const isCountRequest = ({ url }: Request) =>
  new URL(url).searchParams.get('limit') === '0';

/** 引用符で囲んだ ilike の条件（`"%語%"`）を、大文字と小文字を分けずに調べる。 */
const matchesIlike = (value: unknown, quoted: string) => {
  const pattern = quoted
    .slice(1, -1)
    .replace(/\\(["\\])/g, '$1')
    .replace(/\\?[\s\S]/g, (token) => {
      if (token === '%') return '.*';
      if (token === '_') return '.';
      return (token.at(-1) ?? '').replace(/[\\^$.*+?()[\]{}|]/, '\\$&');
    });
  return new RegExp(`^${pattern}$`, 'is').test(String(value));
};

const matchesCondition = (value: unknown, condition: string) => {
  const separator = condition.indexOf('.');
  const operator = condition.slice(0, separator);
  const operand = condition.slice(separator + 1);
  if (operator === 'eq') return String(value) === operand;
  if (operator === 'gte') return String(value) >= operand;
  if (operator === 'in') {
    return operand.slice(1, -1).split(',').includes(String(value));
  }
  if (operator === 'ilike') return matchesIlike(value, operand);
  throw new Error(`想定していない条件です: ${condition}`);
};

const RESERVED_PARAMS = ['select', 'order', 'offset', 'limit', 'columns'];

/** PostgREST の条件を満たす行を返す。使っていない書き方は、黙って無視せずに失敗させる。 */
const selectRows = (rows: Row[], params: URLSearchParams) =>
  rows.filter((row) =>
    [...params].every(([key, condition]) => {
      if (RESERVED_PARAMS.includes(key) || key.endsWith('.order')) return true;
      if (key !== 'or') return matchesCondition(row[key], condition);
      const alternatives = [
        ...condition.matchAll(/(\w+)\.(ilike\."(?:[^"\\]|\\.)*")/g),
      ];
      if (`(${alternatives.map(([text]) => text).join(',')})` !== condition) {
        throw new Error(`想定していない条件です: ${condition}`);
      }
      return alternatives.some(([, column = '', alternative = '']) =>
        matchesCondition(row[column], alternative),
      );
    }),
  );

const compareValues = (left: unknown, right: unknown) =>
  typeof left === 'number' && typeof right === 'number'
    ? left - right
    : String(left) < String(right)
      ? -1
      : Number(String(left) > String(right));

const sortRows = (rows: Row[], order: string | null) => {
  const keys = order?.split(',').map((key) => key.split('.')) ?? [];
  return rows.toSorted((left, right) => {
    for (const [column = '', direction] of keys) {
      const result = compareValues(left[column], right[column]);
      if (result !== 0) return direction === 'desc' ? -result : result;
    }
    return 0;
  });
};

const countPosts = () => {
  const groups = Object.groupBy(
    state.tables.feedbacks,
    ({ category, status }) => `${category}/${status}`,
  );
  return Object.entries(groups).map(([key, rows = []]) => {
    const [category, status] = key.split('/');
    return { category, status, total: rows.length };
  });
};

const addToCount = (
  feedbackId: unknown,
  column: 'vote_count' | 'comment_count',
  step: number,
) => {
  const { tables } = state;
  tables.feedbacks = tables.feedbacks.map((post) =>
    post.feedback_id === feedbackId
      ? { ...post, [column]: Number(post[column]) + step }
      : post,
  );
};

/** 列の既定値と、投稿者の結合を足した行を作る。 */
const buildInsertedRow = (table: TableName, values: Row): Row => {
  if (table === 'feedback_votes') return values;
  const now = new Date().toISOString();
  const { userId, nickname } = state.viewer ?? {};
  const common = {
    created_at: now,
    updated_at: now,
    user: { user_id: userId, nickname, image: null },
  };
  if (table === 'feedback_comments') return { ...common, ...values };
  return {
    ...common,
    status: 'NEW',
    priority: null,
    admin_note: null,
    merged_into_id: null,
    vote_count: 0,
    comment_count: 0,
    status_history: [],
    ...values,
  };
};

const insertRow = (table: TableName, values: Row) => {
  const inserted = buildInsertedRow(table, values);
  state.tables[table] = [...state.tables[table], inserted];
  if (table === 'feedback_votes') {
    addToCount(values.feedback_id, 'vote_count', 1);
  }
  if (table === 'feedback_comments') {
    addToCount(values.feedback_id, 'comment_count', 1);
  }
  return [inserted];
};

const PRIMARY_KEYS: Record<TableName, string[]> = {
  feedbacks: ['feedback_id'],
  feedback_votes: ['feedback_id', 'user_id'],
  feedback_comments: ['comment_id'],
  feedback_deletions: ['feedback_id'],
};

/** 主キーが同じ行が、もうあるか */
const isKeyTaken = (table: TableName, values: Row) =>
  state.tables[table].some((row) =>
    PRIMARY_KEYS[table].every((column) => row[column] === values[column]),
  );

const rejectTakenKey = (table: TableName) =>
  Response.json(
    {
      code: '23505',
      message: `duplicate key value violates unique constraint "${table}_pkey"`,
    },
    { status: 409 },
  );

/** 投稿を作る関数。引数の `p_` を外した名前が、そのまま列の名前になる。要素は投稿の列ではないので持たない。 */
const createPost = async (request: Request) => {
  const { p_element: _element, ...args } = (await request.json()) as Row;
  const values = Object.fromEntries(
    Object.entries(args).map(([name, value]) => [
      name.replace(/^p_/, ''),
      value,
    ]),
  );
  if (isKeyTaken('feedbacks', values)) return rejectTakenKey('feedbacks');
  insertRow('feedbacks', { ...values, user_id: state.viewer?.userId });
  return new Response(null, { status: 204 });
};

const updatePosts = (matched: Row[], values: Row) => {
  const changedAt = new Date().toISOString();
  const updated = new Map(
    matched.map((post) => [
      post,
      {
        ...post,
        ...values,
        updated_at: changedAt,
        status_history:
          isNil(values.status) || values.status === post.status
            ? post.status_history
            : [
                ...(post.status_history as Row[]),
                { status: values.status, changed_at: changedAt },
              ],
      },
    ]),
  );
  const { tables } = state;
  tables.feedbacks = tables.feedbacks.map((post) => updated.get(post) ?? post);
  return [...updated.values()];
};

const deleteRows = (table: TableName, matched: Row[]) => {
  const { tables } = state;
  tables[table] = tables[table].filter((row) => !matched.includes(row));
  if (table === 'feedback_votes') {
    for (const { feedback_id } of matched) {
      addToCount(feedback_id, 'vote_count', -1);
    }
  }
  return matched;
};

const DENIED = { status: 403 };

/** 運営が投稿を削除し、元の内容と理由を記録に移す関数 */
const deleteAsModerator = async (request: Request) => {
  if (state.viewer?.role !== 'MODERATOR') {
    return Response.json({ code: '42501', message: '拒否' }, DENIED);
  }
  const { p_feedback_id, p_reason } = (await request.json()) as Row;
  const { tables, viewer } = state;
  const matched = tables.feedbacks.filter(
    ({ feedback_id }) => feedback_id === p_feedback_id,
  );
  deleteRows('feedbacks', matched);
  tables.feedback_deletions = [
    ...tables.feedback_deletions,
    ...matched.map(({ created_at, user, ...post }) => ({
      ...post,
      posted_at: created_at,
      reason: p_reason,
      deleted_at: new Date().toISOString(),
      author: user,
      moderator: { nickname: viewer.nickname },
    })),
  ];
  return new Response(null, { status: 204 });
};

/** 対応が終わった投稿への投票と取り消しは、本物の DB のトリガーが拒否する */
const isVoteClosed = (table: TableName, targets: Row[]) =>
  table === 'feedback_votes' &&
  state.tables.feedbacks.some(
    ({ feedback_id, status }) =>
      !isVotingOpen(status as FeedbackDetail['status']) &&
      targets.some((vote) => vote.feedback_id === feedback_id),
  );

/** 書き込み。票数・コメント数・状態の履歴は、本物の DB のトリガーと同じく書き込みに合わせて変える。 */
const writeRows = async (
  request: Request,
  table: TableName,
  matched: Row[],
) => {
  if (request.method === 'DELETE') return deleteRows(table, matched);
  const values = (await request.json()) as Row;
  if (request.method === 'POST') return insertRow(table, values);
  if (request.method === 'PATCH' && table === 'feedbacks') {
    return updatePosts(matched, values);
  }
  throw new Error(`想定していない要求です: ${request.method} ${table}`);
};

/** 運営だけが読む列。本物の DB は、運営にも関数からしか返さない */
const MODERATION_COLUMNS = ['admin_note', 'page_url', 'browser_info'];

const readModerationInfo = (feedbackId: string | null) =>
  state.viewer?.role === 'MODERATOR'
    ? state.tables.feedbacks
        .filter(({ feedback_id }) => feedback_id === feedbackId)
        .map((post) =>
          Object.fromEntries(
            MODERATION_COLUMNS.map((column) => [column, post[column] ?? null]),
          ),
        )
    : [];

/** 未ログインの人と、許可の無い列を含む取得は、本物の DB が拒否する */
const isReadDenied = (table: TableName, select: string | null) =>
  isNil(state.viewer) ||
  (table === 'feedbacks' &&
    (isNil(select) ||
      select
        .split(',')
        .some((column) => ['*', ...MODERATION_COLUMNS].includes(column))));

const respondWithRows = (request: Request, rows: Row[]) => {
  if (request.headers.get('accept')?.includes('vnd.pgrst.object')) {
    return rows.length === 1
      ? Response.json(rows[0])
      : Response.json(
          {
            code: 'PGRST116',
            message: 'Cannot coerce the result to a single JSON object',
            details: `The result contains ${rows.length} rows`,
          },
          { status: 406 },
        );
  }
  return Response.json(rows);
};

const answer = async (request: Request): Promise<Response> => {
  const { pathname, searchParams } = new URL(request.url);
  const name = pathname.replace('/rest/v1/', '');
  const { viewer, tables } = state;
  if (name === 'rpc/get_current_user') {
    return Response.json(
      isNil(viewer) ? [] : [{ user_id: viewer.userId, role: viewer.role }],
    );
  }
  if (name === 'rpc/count_feedbacks_by_category_and_status') {
    return Response.json(countPosts());
  }
  if (name === 'rpc/create_feedback') {
    return createPost(request);
  }
  if (name === 'rpc/delete_feedback_as_moderator') {
    return deleteAsModerator(request);
  }
  if (name === 'rpc/get_feedback_moderation_info') {
    return respondWithRows(
      request,
      readModerationInfo(searchParams.get('p_feedback_id')),
    );
  }
  if (!isTableName(name)) {
    throw new Error(`想定していない要求です: ${request.method} ${name}`);
  }
  // 削除の記録は、運営以外には1行も返らない
  const isHidden =
    name === 'feedback_deletions' && viewer?.role !== 'MODERATOR';
  const matched = isHidden ? [] : selectRows(tables[name], searchParams);
  if (request.method !== 'GET') {
    const targets =
      request.method === 'POST'
        ? [(await request.clone().json()) as Row]
        : matched;
    if (isVoteClosed(name, targets)) {
      return Response.json(
        { code: '42501', message: 'この投稿への投票は終了しました' },
        { status: 403 },
      );
    }
    if (
      request.method === 'POST' &&
      targets.some((row) => isKeyTaken(name, row))
    )
      return request.headers.get('prefer')?.includes('ignore-duplicates')
        ? respondWithRows(request, [])
        : rejectTakenKey(name);
    return respondWithRows(request, await writeRows(request, name, matched));
  }
  if (isReadDenied(name, searchParams.get('select'))) {
    return Response.json(
      { code: '42501', message: `permission denied for table ${name}` },
      { status: 403 },
    );
  }
  const historyOrder = searchParams.get('status_history.order');
  const sorted = sortRows(matched, searchParams.get('order')).map((row) =>
    isNil(historyOrder)
      ? row
      : {
          ...row,
          status_history: sortRows(row.status_history as Row[], historyOrder),
        },
  );
  const offset = Number(searchParams.get('offset') ?? 0);
  const limit = Number(searchParams.get('limit') ?? sorted.length);
  return Response.json(sorted.slice(offset, offset + limit), {
    headers: { 'content-range': `${offset}-*/${sorted.length}` },
  });
};

const buildClient = async () => {
  const { createClient } = await vi.importActual<
    typeof import('@supabase/supabase-js')
  >('@supabase/supabase-js');
  const client = createClient<Database>(DB_URL, 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        return (await state.respond?.(request)) ?? answer(request);
      },
    },
  });
  const readAuthUser = () => {
    if (state.isAuthDown?.()) {
      return {
        data: { user: null },
        error: new AuthRetryableFetchError('down', 503),
      };
    }
    return isNil(state.viewer)
      ? { data: { user: null }, error: new AuthSessionMissingError() }
      : { data: { user: { id: 'auth-user' } }, error: null };
  };
  client.auth.getUser = async () =>
    readAuthUser() as Awaited<ReturnType<typeof client.auth.getUser>>;
  return client;
};

let client: ReturnType<typeof buildClient> | undefined;
const createDbClient = () => {
  client ??= buildClient();
  return client;
};

/**
 * `@/lib/supabase/server` の代わり。クエリは本物の SDK で組み立て、応答だけをメモリ上の投稿から返す。
 * 呼び出すテストで `vi.mock('@/lib/supabase/server', async () => (await import('@/__tests__/helpers/feedbackDb')).supabaseServer)` とする。
 */
export const supabaseServer = { createClient: createDbClient, createDbClient };

/** `@/lib/supabase/client` の代わり。ログイン状態は変わらない。 */
export const supabaseBrowser = {
  createClient: () => ({
    auth: {
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => undefined } },
      }),
    },
  }),
};
