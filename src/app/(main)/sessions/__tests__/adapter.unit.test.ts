import { beforeEach, describe, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => ({
  createDbClient: vi.fn(),
  createClient: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => mock);

import {
  getHistorySessions,
  getNextUpcomingSession,
  getUpcomingSessions,
} from '../adapter';

type Row = Record<string, unknown>;
let blocks: Row[];
const calls: {
  table: string;
  orders: string[];
  group: string | null;
  range: [number, number] | null;
}[] = [];
let participants: Row[] = [];
let sessions: Row[] = [];
class Query {
  table: string;
  orders: string[] = [];
  group: string | null = null;
  page: [number, number] | null = null;
  maxRows: number | undefined;
  ids: string[] | null = null;
  filters: ((row: Row) => boolean)[] = [];
  selection = '';
  constructor(table: string) {
    this.table = table;
  }
  select(columns: string) {
    this.selection = columns;
    return this;
  }
  eq(column: string, value: string) {
    this.filters.push((row) => row[column] === value);
    return this;
  }
  neq(column: string, value: string) {
    this.filters.push((row) => row[column] !== value);
    return this;
  }
  contains() {
    return this;
  }
  in(column: string, values: string[]) {
    if (column === 'game_session_id') this.ids = values;
    this.filters.push((row) => values.includes(String(row[column])));
    return this;
  }
  not(column: string) {
    if (column === 'schedule_date') this.group = 'scheduled';
    return this;
  }
  is(column: string) {
    if (column === 'schedule_date') this.group = 'unscheduled';
    return this;
  }
  order(column: string) {
    this.orders.push(column);
    return this;
  }
  range(start: number, end: number) {
    this.page = [start, end];
    return this;
  }
  limit(value: number, options?: { referencedTable: string }) {
    if (options === undefined) this.maxRows = value;
    return this;
  }
  // biome-ignore lint/suspicious/noThenProperty: SupabaseクエリのPromiseLikeを再現するため
  then<TResult1 = unknown, TResult2 = never>(
    resolve?:
      | ((value: {
          data: Row[];
          error: null;
          count: number;
        }) => TResult1 | PromiseLike<TResult1>)
      | null,
    reject?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    calls.push({
      table: this.table,
      orders: this.orders,
      group: this.group,
      range: this.page,
    });
    let rows =
      this.table === 'session_participants'
        ? participants
        : this.table === 'game_sessions'
          ? sessions
          : this.table === 'game_schedule_time_blocks'
            ? blocks
            : [];
    if (this.table === 'game_sessions' && !this.ids)
      rows = rows.filter((row) => row.created_by_id === 'owner');
    rows = rows.filter((row) => this.filters.every((filter) => filter(row)));
    if (this.group === 'scheduled')
      rows = rows.filter((row) => row.schedule_date !== null);
    if (this.group === 'unscheduled')
      rows = rows.filter((row) => row.schedule_date === null);
    if (
      this.selection.includes('pending_applications:') ||
      this.selection.includes('submission:')
    ) {
      rows = [];
    }
    const count = rows.length;
    if (this.page) rows = rows.slice(this.page[0], this.page[1] + 1);
    return Promise.resolve({
      data: rows.slice(0, this.maxRows),
      error: null,
      count,
    }).then(resolve, reject);
  }
}
const db = { from: (table: string) => new Query(table) };

beforeEach(() => {
  calls.length = 0;
  participants = [
    {
      session_id: 'both',
      user_id: 'owner',
      participant_type: 'PLAYER',
      participant_status: 'CONFIRMED',
    },
  ];
  sessions = [
    {
      game_session_id: 'host',
      created_by_id: 'owner',
      session_phase: 'PREPARATION',
      schedule_date: null,
      scenario_id: null,
      participants: [],
      scenario: null,
    },
    {
      game_session_id: 'both',
      created_by_id: 'owner',
      session_phase: 'COMPLETED',
      schedule_date: '2026-11-01T20:00:00+00:00',
      scenario_id: null,
      participants: [],
      scenario: null,
    },
  ];
  blocks = [];
  mock.createDbClient.mockResolvedValue(db);
});

describe('セッション取得のスコープ', () => {
  it('主催のみも含み、日程なしをDBで独立ページングする', async () => {
    const result = await getUpcomingSessions(
      'owner',
      'date_asc',
      20,
      0,
      'unscheduled',
    );
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(
      result.data.sessions.map((session) => [
        session.gameSessionId,
        session.myRole,
        session.isHost,
      ]),
    ).toEqual([['host', null, true]]);
    expect(
      calls
        .filter(
          (call) =>
            call.table === 'game_sessions' && call.group === 'unscheduled',
        )
        .every(
          (call) =>
            call.orders.length === 0 ||
            call.orders.join(',') === 'created_at,game_session_id',
        ),
    ).toBe(true);
  });
  it('主催兼PLAYERは履歴のPLAYERフィルターにも含まれる', async () => {
    const result = await getHistorySessions('owner', ['player']);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(
      result.data.sessions.map((session) => [
        session.gameSessionId,
        session.myRole,
        session.isHost,
      ]),
    ).toEqual([['both', 'PLAYER', true]]);
    expect(
      calls.some(
        (call) =>
          call.orders.join(',') === 'schedule_date,created_at,game_session_id',
      ),
    ).toBe(true);
  });
});

const today = '2026-12-01';
const confirmedSession = (id: string, overrides: Row = {}): Row => ({
  game_session_id: id,
  session_name: id,
  session_phase: 'PREPARATION',
  schedule_phase: 'CONFIRMED',
  schedule_date: `${today}T10:00:00+00:00`,
  ...overrides,
});

describe('getNextUpcomingSession', () => {
  it('主催・参加確定済みに絞り、JST の日付境界と複数の確定枠を考慮する', async () => {
    participants = [
      ['next', 'owner', 'CONFIRMED'],
      ['pending', 'owner', 'PENDING'],
      ['withdrawn', 'owner', 'WITHDRAWN'],
      ['other-user', 'other', 'CONFIRMED'],
    ].map(([id, userId, status]) => ({
      session_id: id,
      user_id: userId,
      participant_status: status,
    }));
    // 日本時間では今日の0時
    const midnight = '2026-11-30T15:00:00+00:00';
    sessions = [
      confirmedSession('pending', { schedule_date: midnight }),
      confirmedSession('withdrawn', { schedule_date: midnight }),
      confirmedSession('other-user', { schedule_date: midnight }),
      confirmedSession('adjusting', {
        created_by_id: 'owner',
        schedule_phase: 'ADJUSTING',
        schedule_date: midnight,
      }),
      confirmedSession('completed', {
        created_by_id: 'owner',
        session_phase: 'COMPLETED',
        schedule_date: midnight,
      }),
      confirmedSession('host', { created_by_id: 'owner' }),
      confirmedSession('next', { schedule_date: '2026-11-30T20:00:00+00:00' }),
    ];
    blocks = [
      {
        session_id: 'next',
        start_at: '2026-12-03T12:00:00Z',
        end_at: '2026-12-03T13:00:00Z',
      },
      {
        session_id: 'next',
        start_at: '2026-11-30T14:30:00Z',
        end_at: '2026-11-30T15:30:00Z',
      },
      {
        session_id: 'next',
        start_at: '2026-11-30T15:00:00Z',
        end_at: '2026-11-30T15:30:00Z',
      },
    ];

    expect(await getNextUpcomingSession('owner', today)).toEqual({
      success: true,
      data: {
        gameSessionId: 'next',
        sessionName: 'next',
        startsAt: '2026-12-01T00:00:00+09:00',
        today,
      },
    });
  });

  it.each([
    [`${today}T10:00:00+00:00`, '2026-12-01T19:00:00+09:00'],
    ['2026-11-30T15:00:00+00:00', '2026-12-01T00:00:00+09:00'],
    [today, today],
  ])('確定枠がない主催セッションの保存済み日程 %s を使う', async (date, startsAt) => {
    sessions = [
      confirmedSession('host', {
        created_by_id: 'owner',
        schedule_date: date,
      }),
    ];

    expect(await getNextUpcomingSession('owner', today)).toEqual({
      success: true,
      data: { gameSessionId: 'host', sessionName: 'host', startsAt, today },
    });
  });

  it('過去の確定枠しかない場合は null を返す', async () => {
    sessions = [confirmedSession('host', { created_by_id: 'owner' })];
    blocks = [
      {
        session_id: 'host',
        start_at: '2026-11-30T14:30:00Z',
        end_at: '2026-11-30T15:30:00Z',
      },
    ];

    expect(await getNextUpcomingSession('owner', today)).toEqual({
      success: true,
      data: null,
    });
  });

  it('取得に失敗した場合は Result のエラーを返す', async () => {
    const error = new Error('取得失敗');
    mock.createDbClient.mockRejectedValueOnce(error);

    expect(await getNextUpcomingSession('owner', today)).toEqual({
      success: false,
      error,
    });
  });
});
