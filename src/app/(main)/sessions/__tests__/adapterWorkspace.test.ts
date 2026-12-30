import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCalendarAvailability,
  getCalendarSessions,
  getHistoryOverview,
  getHistorySessions,
  getUpcomingSessions,
  searchPublicSessions,
} from '../adapter';

vi.mock('@/lib/supabase/server', () => ({
  createDbClient: vi.fn(),
  createClient: vi.fn(),
}));

import { createDbClient } from '@/lib/supabase/server';

type Row = Record<string, unknown>;
type Call = {
  table: string;
  selection: string;
  filters: [string, string, unknown][];
  orders: [string, boolean][];
  range?: [number, number];
};

const data: Record<string, Row[]> = {};
const calls: Call[] = [];
let failTable = '';

class Query {
  private call: Call;
  private maxRows: number | undefined;
  constructor(table: string) {
    this.call = { table, selection: '', filters: [], orders: [] };
    calls.push(this.call);
  }
  select(selection: string) {
    this.call.selection = selection;
    return this;
  }
  filter(op: string, column: string, value: unknown) {
    this.call.filters.push([op, column, value]);
    return this;
  }
  eq(column: string, value: unknown) {
    return this.filter('eq', column, value);
  }
  neq(column: string, value: unknown) {
    return this.filter('neq', column, value);
  }
  in(column: string, value: unknown[]) {
    return this.filter('in', column, value);
  }
  is(column: string, value: unknown) {
    return this.filter('is', column, value);
  }
  not(column: string, _operator: string, value: unknown) {
    return this.filter('not', column, value);
  }
  lt(column: string, value: unknown) {
    return this.filter('lt', column, value);
  }
  gt(column: string, value: unknown) {
    return this.filter('gt', column, value);
  }
  gte(column: string, value: unknown) {
    return this.filter('gte', column, value);
  }
  contains(column: string, value: string[]) {
    return this.filter('contains', column, value);
  }
  order(
    column: string,
    options: { ascending: boolean; referencedTable?: string },
  ) {
    if (options.referencedTable !== undefined) return this;
    this.call.orders.push([column, options.ascending]);
    return this;
  }
  range(start: number, end: number) {
    this.call.range = [start, end];
    return this;
  }
  limit(value: number, options?: { referencedTable: string }) {
    if (options === undefined) {
      this.maxRows = value;
      return this;
    }
    return this.filter('limit', options.referencedTable, value);
  }
  // biome-ignore lint/suspicious/noThenProperty: Supabase の await 可能なクエリを模擬する
  then(
    resolve: (result: {
      data: Row[] | null;
      count: number | null;
      error: { message: string } | null;
    }) => unknown,
  ) {
    if (this.call.table === failTable)
      return Promise.resolve(
        resolve({
          data: null,
          count: null,
          error: { message: 'query failed' },
        }),
      );
    const matchingChildren = (row: Row, column: string, value: unknown) =>
      (
        data[
          column === 'submission.user_id'
            ? 'session_availability_time_blocks'
            : 'session_participants'
        ] ?? []
      ).filter(
        (child) =>
          child.session_id === row.game_session_id &&
          child[column.split('.')[1] ?? ''] === value,
      );
    let rows = data[this.call.table] ?? [];
    if (
      this.call.table === 'session_availability_time_blocks' &&
      this.call.selection.includes('session:game_sessions!inner(')
    ) {
      rows = rows.flatMap((row) => {
        const session = data.game_sessions?.find(
          ({ game_session_id }) => game_session_id === row.session_id,
        );
        return session
          ? [
              {
                ...row,
                session,
                'session.schedule_phase': session.schedule_phase,
                'session.session_phase': session.session_phase,
              },
            ]
          : [];
      });
    }
    rows = rows.filter((row) =>
      this.call.filters.every(([op, column, value]) => {
        const current = row[column];
        // 主催者は、テストの行では作成者と GM の2人
        if (op === 'contains')
          return (
            column === 'manager_ids' &&
            Array.isArray(value) &&
            value.every((userId) =>
              [row.created_by_id, row.keeper_id].includes(userId),
            )
          );
        if (op === 'limit') return true;
        if (
          op === 'eq' &&
          column.includes('.') &&
          !column.startsWith('session.')
        )
          return matchingChildren(row, column, value).length > 0;
        if (op === 'eq' || op === 'is') return current === value;
        if (op === 'neq' || op === 'not') return current !== value;
        if (op === 'in') return Array.isArray(value) && value.includes(current);
        if (typeof current !== 'string' || typeof value !== 'string')
          return false;
        if (op === 'lt') return current < value;
        if (op === 'gt') return current > value;
        return current >= value;
      }),
    );
    const count = rows.length;
    rows = [...rows].sort((a, b) => {
      for (const [column, ascending] of this.call.orders) {
        const left = a[column];
        const right = b[column];
        if (left === right) continue;
        if (left === null || left === undefined) return 1;
        if (right === null || right === undefined) return -1;
        const comparison = String(left).localeCompare(String(right));
        if (comparison !== 0) return ascending ? comparison : -comparison;
      }
      return 0;
    });
    if (this.call.range)
      rows = rows.slice(this.call.range[0], this.call.range[1] + 1);
    // Supabase の明示 SELECT を再現し、非公開列を返さない。
    if (this.call.table === 'game_sessions') {
      const selected = this.call.selection;
      rows = rows.map((row) =>
        Object.fromEntries(
          Object.entries(row).filter(
            ([key]) =>
              selected.includes(key) ||
              (key === 'scenario' && selected.includes('scenario:')) ||
              (key === 'participants' && selected.includes('participants:')),
          ),
        ),
      );
      if (selected.includes('submission:')) {
        rows = rows.map((row) => ({
          ...row,
          submission: matchingChildren(row, 'submission.user_id', 'viewer'),
        }));
      }
      if (selected.includes('pending_applications:')) {
        rows = rows.map((row) => ({
          ...row,
          // 状態の絞り込みは、問い合わせに付いた条件のとおりに効かせる
          pending_applications: (data.session_participants ?? []).filter(
            (child) =>
              child.session_id === row.game_session_id &&
              this.call.filters.every(
                ([op, column, value]) =>
                  op !== 'eq' ||
                  !column.startsWith('pending_applications.') ||
                  child[column.split('.')[1] ?? ''] === value,
              ),
          ),
        }));
      }
    }
    return Promise.resolve(
      resolve({ data: rows.slice(0, this.maxRows), count, error: null }),
    );
  }
}

const session = (
  id: string,
  phase: string,
  date: string | null,
  host = false,
  created = '2026-01-01',
) => ({
  game_session_id: id,
  session_name: id,
  session_phase: phase,
  schedule_date: date,
  created_at: created,
  created_by_id: host ? 'viewer' : 'other',
  keeper_id: 'other',
  scenario_id: 'scenario',
  scenario: {
    name: 'Scenario',
    system: { name: 'System', color: 'oklch(0.674 0.103 245)' },
    min_playtime: 120,
    max_playtime: 180,
  },
  participants: [],
  max_participant_count: 4,
  remaining_seat_count: 2,
  schedule_phase: 'ADJUSTING',
  visibility: 'PUBLIC',
  gm_memo: 'private',
});
const participant = (id: string, role = 'PLAYER', status = 'CONFIRMED') => ({
  session_id: id,
  user_id: 'viewer',
  participant_type: role,
  participant_status: status,
});

beforeEach(() => {
  for (const key of Object.keys(data)) delete data[key];
  calls.length = 0;
  failTable = '';
  vi.mocked(createDbClient).mockResolvedValue({
    from: (table: string) => new Query(table),
    auth: { getUser: async () => ({ data: { user: null } }) },
  } as never);
});

describe('getHistoryOverview', () => {
  it('年の前後1日を含む完了・参加済みの卓だけ日程と確定参加者を取得する', async () => {
    data.game_sessions = [
      {
        ...session('lower-bound', 'COMPLETED', '2025-12-31'),
        keeper_id: 'viewer',
      },
      session('upper-bound', 'COMPLETED', '2027-01-01'),
      {
        ...session('fallback', 'COMPLETED', '2026-11-01'),
        created_by_id: 'non-participating-creator',
      },
      session('too-old', 'COMPLETED', '2025-12-30'),
      session('too-new', 'COMPLETED', '2027-01-02'),
      session('undated', 'COMPLETED', null),
      session('host', 'COMPLETED', '2026-11-01', true),
      session('cancelled', 'CANCELLED', '2026-11-01'),
      session('pending', 'COMPLETED', '2026-11-01'),
    ];
    data.session_participants = [
      participant('upper-bound', 'SPECTATOR'),
      participant('fallback'),
      participant('too-old'),
      participant('too-new'),
      participant('undated'),
      participant('cancelled'),
      participant('pending', 'PLAYER', 'PENDING'),
      { ...participant('lower-bound', 'SPECTATOR'), user_id: 'spectator' },
      { ...participant('upper-bound', 'KEEPER'), user_id: 'other' },
      {
        ...participant('fallback', 'PLAYER', 'PENDING'),
        user_id: 'not-confirmed',
      },
    ];
    data.game_schedule_time_blocks = [
      {
        game_schedule_time_block_id: '1',
        session_id: 'lower-bound',
        start_at: '2025-12-31T15:30:00Z',
        end_at: '2025-12-31T16:30:00Z',
      },
      {
        game_schedule_time_block_id: '2',
        session_id: 'upper-bound',
        start_at: '2026-12-31T14:30:00Z',
        end_at: '2026-12-31T15:00:00Z',
      },
    ];

    const result = await getHistoryOverview('viewer', '2026-12-06');

    expect(result.success && result.data).toMatchObject({
      year: 2026,
      summary: {
        sessionCount: 3,
        keeperCount: 1,
        playMinutes: 90,
        companionCount: 2,
      },
      facets: {
        roles: { keeper: 1, player: 5, spectator: 1 },
        statuses: { completed: 7, cancelled: 1 },
      },
    });
    const candidateIds = ['fallback', 'lower-bound', 'upper-bound'];
    const blockQueries = calls.filter(
      ({ table }) => table === 'game_schedule_time_blocks',
    );
    expect(blockQueries).toHaveLength(1);
    expect(blockQueries[0]?.filters).toContainEqual([
      'in',
      'session_id',
      candidateIds,
    ]);

    const companionQueries = calls.filter(
      ({ table, filters }) =>
        table === 'session_participants' &&
        filters.some(([op, column]) => op === 'in' && column === 'session_id'),
    );
    expect(companionQueries).toMatchObject([
      {
        selection: 'session_id, user_id',
        filters: expect.arrayContaining([
          ['in', 'session_id', candidateIds],
          ['eq', 'participant_status', 'CONFIRMED'],
        ]),
      },
    ]);
  });

  it('対象IDを分割し、各チャンクの確定参加者を最後のページまで数える', async () => {
    const ids = Array.from(
      { length: 101 },
      (_, index) => `session-${String(index).padStart(3, '0')}`,
    );
    data.game_sessions = ids.map((id) => ({
      ...session(id, 'COMPLETED', '2026-11-01'),
      keeper_id: 'viewer',
    }));
    data.session_participants = [
      ...Array.from({ length: 1001 }, (_, index) => ({
        ...participant('session-000'),
        user_id: `companion-${index}`,
      })),
      { ...participant('session-100'), user_id: 'last-companion' },
    ];

    const result = await getHistoryOverview('viewer', '2026-12-06');

    expect(result.success && result.data.summary).toEqual({
      sessionCount: 101,
      keeperCount: 101,
      playMinutes: 0,
      companionCount: 1002,
    });
    const companionQueries = calls.filter(
      ({ table, selection }) =>
        table === 'session_participants' && selection === 'session_id, user_id',
    );
    expect(companionQueries.map(({ range }) => range)).toEqual([
      [0, 999],
      [1000, 1999],
      [0, 999],
    ]);
    expect(companionQueries.map(({ filters }) => filters)).toEqual([
      expect.arrayContaining([['in', 'session_id', ids.slice(0, 100)]]),
      expect.arrayContaining([['in', 'session_id', ids.slice(0, 100)]]),
      expect.arrayContaining([['in', 'session_id', ids.slice(100)]]),
    ]);
  });

  it('確定日程を取得できなければエラーを返す', async () => {
    data.game_sessions = [session('played', 'COMPLETED', '2026-11-01')];
    data.session_participants = [participant('played')];
    failTable = 'game_schedule_time_blocks';

    const result = await getHistoryOverview('viewer', '2026-12-06');

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.message).toBe('query failed');
  });
});

describe('セッション一覧の取得契約', () => {
  it('募集の状態をすべて外した場合は DB に問い合わせず空の結果を返す', async () => {
    const result = await searchPublicSessions({ phases: [] });

    expect(result).toEqual({
      success: true,
      data: { sessions: [], totalCount: 0 },
    });
    expect(calls).toEqual([]);
  });

  it('公開検索はフォロワー限定のセッションを返さない', async () => {
    data.game_sessions = [
      session('public', 'RECRUITING', '2026-11-01'),
      {
        ...session('followers', 'RECRUITING', '2026-11-02'),
        visibility: 'FOLLOWERS_ONLY',
      },
    ];

    const result = await searchPublicSessions({});

    expect(result).toMatchObject({
      success: true,
      data: { sessions: [{ gameSessionId: 'public' }], totalCount: 1 },
    });
  });

  it('募集の開催日の範囲は、日本時間の日の始まりで区切る', async () => {
    // 比べる値と同じ形にするため、DB の UTC の日時に Z を付けて置く
    data.game_sessions = [
      session('前日の終わり', 'RECRUITING', '2026-11-30T14:59:00.000Z'),
      session('初日の0時', 'RECRUITING', '2026-11-30T15:00:00.000Z'),
      session('最終日の終わり', 'RECRUITING', '2026-12-02T14:59:00.000Z'),
      session('翌日の0時', 'RECRUITING', '2026-12-02T15:00:00.000Z'),
    ];

    const result = await searchPublicSessions({
      dateFrom: new Date('2026-12-01T00:00:00Z'),
      dateTo: new Date('2026-12-02T00:00:00Z'),
    });

    if (!result.success) throw result.error;
    expect(result.data.sessions.map(({ sessionName }) => sessionName)).toEqual([
      '初日の0時',
      '最終日の終わり',
    ]);
  });

  it('開催日で絞った最初のページにだけ、同じ条件で日程が未定の募集の件数を付ける', async () => {
    data.game_sessions = [
      session('範囲内', 'RECRUITING', '2026-12-01T10:00:00.000Z'),
      session('範囲外', 'RECRUITING', '2026-12-10T15:00:00.000Z'),
      session('未定の募集中', 'RECRUITING', null),
      session('未定の準備中', 'PREPARATION', null),
    ];
    const params = {
      phases: ['RECRUITING'] as const,
      dateFrom: new Date('2026-12-01T00:00:00Z'),
      dateTo: new Date('2026-12-02T00:00:00Z'),
    };

    const filtered = await searchPublicSessions({
      ...params,
      phases: [...params.phases],
    });
    if (!filtered.success) throw filtered.error;
    expect(filtered.data).toMatchObject({ totalCount: 1, undatedCount: 1 });

    const secondPage = await searchPublicSessions(
      { ...params, phases: [...params.phases] },
      'date_asc',
      20,
      20,
    );
    if (!secondPage.success) throw secondPage.error;
    expect(secondPage.data).not.toHaveProperty('undatedCount');

    const all = await searchPublicSessions({});
    if (!all.success) throw all.error;
    expect(all.data).not.toHaveProperty('undatedCount');
  });

  it('募集のGMは確定済みのKEEPER参加者から判定する', async () => {
    data.game_sessions = [
      {
        ...session('confirmed', 'RECRUITING', '2026-11-01'),
        keeper_id: null,
      },
      session('pending', 'RECRUITING', '2026-11-02'),
      session('withdrawn', 'RECRUITING', '2026-11-03'),
    ];
    data.session_participants = [
      participant('confirmed', 'KEEPER'),
      participant('pending', 'KEEPER', 'PENDING'),
      participant('pending'),
      participant('withdrawn', 'KEEPER', 'WITHDRAWN'),
    ];

    const result = await searchPublicSessions({});

    expect(result).toMatchObject({
      success: true,
      data: {
        sessions: [
          { gameSessionId: 'confirmed', isKeeperUndecided: false },
          { gameSessionId: 'pending', isKeeperUndecided: true },
          { gameSessionId: 'withdrawn', isKeeperUndecided: true },
        ],
      },
    });
    const keeperQueries = calls.filter(
      ({ table, filters }) =>
        table === 'session_participants' &&
        filters.some(
          ([op, column, value]) =>
            op === 'eq' && column === 'participant_type' && value === 'KEEPER',
        ),
    );
    expect(keeperQueries).toMatchObject([
      {
        filters: expect.arrayContaining([
          ['in', 'session_id', ['confirmed', 'pending', 'withdrawn']],
          ['eq', 'participant_status', 'CONFIRMED'],
        ]),
      },
    ]);
  });

  it('再調整中に残した遊んだ日を、参加予定と募集の開催日に使わない', async () => {
    data.game_sessions = [
      { ...session('rescheduled', 'RECRUITING', null, true) },
      {
        ...session('confirmed', 'RECRUITING', '2026-11-01', true),
        schedule_phase: 'CONFIRMED',
      },
    ];
    data.game_schedule_time_blocks = ['rescheduled', 'confirmed'].map((id) => ({
      game_schedule_time_block_id: id,
      session_id: id,
      start_at: '2026-11-01T01:00:00Z',
      end_at: '2026-11-01T03:00:00Z',
    }));
    vi.mocked(createDbClient).mockResolvedValue({
      from: (table: string) => new Query(table),
      auth: { getUser: async () => ({ data: { user: { id: 'viewer' } } }) },
    } as never);

    for (const result of [
      await getUpcomingSessions('viewer'),
      await searchPublicSessions({}),
    ]) {
      if (!result.success) throw result.error;
      expect(
        Object.fromEntries(
          result.data.sessions.map(({ gameSessionId, scheduleTimeBlocks }) => [
            gameSessionId,
            scheduleTimeBlocks,
          ]),
        ),
      ).toEqual({
        rescheduled: [],
        confirmed: [
          { startAt: '2026-11-01T01:00:00Z', endAt: '2026-11-01T03:00:00Z' },
        ],
      });
    }
  });

  it(
    '再調整中に、前に提出した時間帯がすべて過ぎている人のカードは、スケジュールの提出を促す',
    { meta: { criteria: ['sessions.schedule.reschedule.list-action'] } },
    async () => {
      const rescheduledAt = '2026-11-02T00:00:00Z';
      const past = '2000-01-01T00:00:00Z';
      const future = '2999-01-01T00:00:00Z';
      const cases = [
        { id: 'past', rescheduled: rescheduledAt, end: past },
        { id: 'future', rescheduled: rescheduledAt, end: future },
        { id: 'first-time', rescheduled: null, end: past },
      ];
      data.game_sessions = cases.map(({ id, rescheduled }) => ({
        ...session(id, 'PREPARATION', null, true),
        rescheduled_at: rescheduled,
      }));
      data.session_availability_time_blocks = cases.map(({ id, end }) => ({
        session_id: id,
        user_id: 'viewer',
        end_at: end,
      }));

      const result = await getUpcomingSessions('viewer', 'date_asc', 20);

      if (!result.success) throw result.error;
      expect(
        Object.fromEntries(
          result.data.sessions.map(({ gameSessionId, actionLabel }) => [
            gameSessionId,
            actionLabel,
          ]),
        ),
      ).toEqual({
        past: 'スケジュールを提出',
        future: '詳細を見る',
        'first-time': '詳細を見る',
      });
    },
  );

  it(
    'カードの人数と所要時間を変換し、行動の材料を表示ページだけ一括取得する',
    {
      meta: {
        criteria: ['sessions.list.card.pending-applications-data'],
      },
    },
    async () => {
      const hosted = {
        ...session('hosted', 'RECRUITING', '2026-11-02', true),
        participants: [
          participant('hosted', 'KEEPER'),
          participant('hosted', 'PLAYER'),
          participant('hosted', 'SPECTATOR'),
          participant('hosted', 'PLAYER', 'PENDING'),
          participant('hosted', 'PLAYER', 'WITHDRAWN'),
        ],
      };
      data.game_sessions = [
        session('earlier', 'PREPARATION', '2026-11-01', true),
        hosted,
        {
          ...session('joined', 'PREPARATION', '2026-11-03'),
          schedule_phase: 'CONFIRMED',
        },
        session('pending', 'RECRUITING', '2026-11-04'),
      ];
      data.session_participants = [
        participant('joined'),
        participant('pending', 'PLAYER', 'PENDING'),
        {
          ...participant('earlier', 'PLAYER', 'PENDING'),
          user_id: 'applicant',
        },
        { ...participant('hosted', 'PLAYER', 'PENDING'), user_id: 'applicant' },
        {
          ...participant('hosted', 'SPECTATOR', 'PENDING'),
          user_id: 'applicant-2',
        },
        { ...participant('hosted'), user_id: 'confirmed' },
        {
          ...participant('hosted', 'PLAYER', 'WITHDRAWN'),
          user_id: 'withdrawn',
        },
        { ...participant('joined', 'PLAYER', 'PENDING'), user_id: 'applicant' },
      ];
      data.session_availability_time_blocks = [
        { session_id: 'hosted', user_id: 'someone-else' },
        { session_id: 'joined', user_id: 'viewer' },
        { session_id: 'joined', user_id: 'viewer' },
      ];

      const result = await getUpcomingSessions('viewer', 'date_asc', 3, 1);

      expect(result.success && result.data).toMatchObject({
        totalCount: 4,
        sessions: [
          {
            gameSessionId: 'hosted',
            confirmedCount: 2,
            maxParticipantCount: 4,
            scenario: {
              minPlaytime: 120,
              maxPlaytime: 180,
              system: { color: 'oklch(0.674 0.103 245)' },
            },
            pendingApplicationCount: 2,
            hasAvailabilitySubmission: false,
            actionLabel: '申請を確認',
          },
          {
            gameSessionId: 'joined',
            pendingApplicationCount: 0,
            hasAvailabilitySubmission: true,
            actionLabel: '詳細を見る',
          },
          {
            gameSessionId: 'pending',
            myParticipantStatus: 'PENDING',
            pendingApplicationCount: 0,
            hasAvailabilitySubmission: false,
            actionLabel: '承認待ち',
          },
        ],
      });
      const listQuery = calls.find((call) =>
        call.selection.includes('participants:session_participants'),
      );
      expect(listQuery?.selection).toContain('max_participant_count');
      expect(listQuery?.selection).toContain('min_playtime, max_playtime');
      expect(listQuery?.selection).toContain(
        'participant_status, participant_type',
      );
      const actionQueries = calls.filter((call) =>
        /pending_applications:|submission:/.test(call.selection),
      );
      expect(actionQueries).toHaveLength(2);
      for (const query of actionQueries) {
        expect(query.filters).toContainEqual([
          'in',
          'game_session_id',
          ['hosted', 'joined', 'pending'],
        ]);
      }

      calls.length = 0;
      expect(await getUpcomingSessions('viewer', 'date_asc', 3, 4)).toEqual({
        success: true,
        data: { sessions: [], totalCount: 4 },
      });
      expect(
        calls.some((call) =>
          /pending_applications:|submission:/.test(call.selection),
        ),
      ).toBe(false);
    },
  );

  it('履歴にも確定人数・上限0・未設定のシナリオ所要時間が載る', async () => {
    const historyParticipants = [
      {
        ...participant('history'),
        user: { nickname: 'PL', image: null },
      },
      {
        ...participant('history', 'SPECTATOR'),
        user_id: 'spectator',
        user: { nickname: '観戦者', image: null },
      },
      {
        ...participant('history', 'PLAYER', 'WITHDRAWN'),
        user_id: 'withdrawn',
      },
    ];
    data.session_participants = historyParticipants;
    data.game_sessions = [
      {
        ...session('history', 'COMPLETED', null, true),
        max_participant_count: 0,
        scenario: {
          name: 'Scenario',
          system: null,
          min_playtime: null,
          max_playtime: null,
        },
        participants: historyParticipants,
      },
    ];

    const result = await getHistorySessions('viewer');

    expect(result.success && result.data).toMatchObject({
      totalCount: 1,
      sessions: [
        {
          confirmedCount: 1,
          maxParticipantCount: 0,
          scenario: { minPlaytime: null, maxPlaytime: null },
          participants: [
            { userId: 'spectator', nickname: '観戦者', image: null },
            { userId: 'viewer', nickname: 'PL', image: null },
          ],
          durationMinutes: null,
        },
      ],
    });
    expect(
      calls.some((call) =>
        /pending_applications:|submission:/.test(call.selection),
      ),
    ).toBe(false);
  });

  it(
    'カードの役割を、作成者・GM・参加の種類から決める',
    { meta: { criteria: ['sessions.list.card.roles-data'] } },
    async () => {
      data.game_sessions = [
        session('organizer', 'RECRUITING', null, true),
        {
          ...session('organizer-keeper', 'RECRUITING', null, true),
          keeper_id: 'viewer',
        },
        { ...session('keeper', 'RECRUITING', null), keeper_id: 'viewer' },
        session('player', 'RECRUITING', null),
        session('spectator', 'RECRUITING', null),
      ];
      data.session_participants = [
        participant('player'),
        participant('spectator', 'SPECTATOR'),
      ];

      const result = await getUpcomingSessions('viewer');

      expect(
        result.success &&
          Object.fromEntries(
            result.data.sessions.map((row) => [
              row.gameSessionId,
              { isOrganizer: row.isOrganizer, myRole: row.myRole },
            ]),
          ),
      ).toEqual({
        organizer: { isOrganizer: true, myRole: null },
        'organizer-keeper': { isOrganizer: true, myRole: 'KEEPER' },
        keeper: { isOrganizer: false, myRole: 'KEEPER' },
        player: { isOrganizer: false, myRole: 'PLAYER' },
        spectator: { isOrganizer: false, myRole: 'SPECTATOR' },
      });
    },
  );

  it('主催と非辞退参加の和集合を重複なく返し、日程別の件数とページ境界を保つ', async () => {
    data.game_sessions = [
      session('a', 'RECRUITING', '2026-11-01', true),
      session('b', 'PREPARATION', '2026-11-01'),
      session('c', 'RECRUITING', null, true),
      { ...session('d', 'RECRUITING', null), keeper_id: 'viewer' },
      session('withdrawn', 'RECRUITING', null),
    ];
    data.session_participants = [
      participant('a'),
      participant('b'),
      participant('withdrawn', 'PLAYER', 'WITHDRAWN'),
    ];
    const scheduled = await getUpcomingSessions(
      'viewer',
      'date_asc',
      1,
      1,
      'scheduled',
    );
    const unscheduled = await getUpcomingSessions(
      'viewer',
      'date_asc',
      1,
      0,
      'unscheduled',
    );
    expect(scheduled.success && scheduled.data).toMatchObject({
      totalCount: 2,
      sessions: [{ gameSessionId: 'b', myRole: 'PLAYER', isHost: false }],
    });
    expect(unscheduled.success && unscheduled.data).toMatchObject({
      totalCount: 2,
      recruitingCount: 2,
      sessions: [
        {
          gameSessionId: 'c',
          myRole: null,
          myParticipantStatus: null,
          isHost: true,
          isOrganizer: true,
        },
      ],
    });
    const lists = calls.filter(
      (call) =>
        call.table === 'game_sessions' &&
        call.selection.includes('participants:session_participants'),
    );
    expect(lists.map((call) => [call.orders, call.range])).toEqual([
      [
        [
          ['schedule_date', true],
          ['created_at', true],
          ['game_session_id', true],
        ],
        [0, 1],
      ],
      [
        [
          ['created_at', true],
          ['game_session_id', true],
        ],
        [0, 0],
      ],
    ]);
    const created = await getUpcomingSessions(
      'viewer',
      'created_desc',
      1,
      0,
      'unscheduled',
    );
    expect(created.success && created.data.sessions[0]?.gameSessionId).toBe(
      'c',
    );
    expect(
      calls
        .filter(
          (call) =>
            call.table === 'game_sessions' &&
            call.selection.includes('participants:session_participants'),
        )
        .at(-1)?.orders,
    ).toEqual([
      ['created_at', false],
      ['game_session_id', true],
    ]);

    const keeperOnly = await getUpcomingSessions(
      'viewer',
      'created_desc',
      1,
      1,
      'unscheduled',
    );
    expect(keeperOnly.success && keeperOnly.data.sessions).toMatchObject([
      {
        gameSessionId: 'd',
        myRole: 'KEEPER',
        isHost: true,
        isOrganizer: false,
      },
    ]);
  });

  it.each([
    ['adjusting', 'adjusting-later'],
    ['recruiting', 'recruiting-later'],
  ] as const)('%s は日程未定とフェーズで絞り込んでから件数と後ページを返す', async (group, expectedId) => {
    data.game_sessions = [
      session('adjusting-first', 'PREPARATION', null, true, '2026-11-01'),
      session('recruiting-first', 'RECRUITING', null, true, '2026-11-02'),
      session('recruiting-later', 'RECRUITING', null, true, '2026-11-03'),
      session('adjusting-later', 'IN_PROGRESS', null, true, '2026-11-04'),
      session('scheduled-recruiting', 'RECRUITING', '2026-12-01', true),
      session('scheduled-adjusting', 'PREPARATION', '2026-12-02', true),
    ];

    const result = await getUpcomingSessions('viewer', 'date_asc', 1, 1, group);

    expect(result.success && result.data).toMatchObject({
      totalCount: 2,
      sessions: [{ gameSessionId: expectedId }],
    });
  });

  it('100件を超える主催IDを分割しても、チャンクを跨ぐ同値の後ページと件数を保つ', async () => {
    data.game_sessions = Array.from({ length: 205 }, (_, index) => {
      const id = `s${String(index).padStart(3, '0')}`;
      const date = [98, 101, 202].includes(index)
        ? null
        : [0, 99, 100].includes(index)
          ? '2026-11-01'
          : '2026-11-02';
      const created = [1, 100, 200].includes(index)
        ? '2027-01-01'
        : '2026-01-01';
      const phase = index === 101 ? 'PREPARATION' : 'RECRUITING';
      return session(id, phase, date, true, created);
    });
    // 主催と参加の重複はチャンクを増やさない。
    data.session_participants = [participant('s100')];
    const dated = await getUpcomingSessions(
      'viewer',
      'date_asc',
      2,
      1,
      'scheduled',
    );
    const undated = await getUpcomingSessions(
      'viewer',
      'date_asc',
      2,
      1,
      'unscheduled',
    );
    const created = await getUpcomingSessions(
      'viewer',
      'created_desc',
      2,
      1,
      'scheduled',
    );
    expect(dated.success && dated.data).toMatchObject({
      totalCount: 202,
      sessions: [{ gameSessionId: 's099' }, { gameSessionId: 's100' }],
    });
    expect(undated.success && undated.data).toMatchObject({
      totalCount: 3,
      recruitingCount: 2,
      sessions: [{ gameSessionId: 's101' }, { gameSessionId: 's202' }],
    });
    expect(created.success && created.data).toMatchObject({
      totalCount: 202,
      sessions: [{ gameSessionId: 's100' }, { gameSessionId: 's200' }],
    });
    const pageCalls = calls.filter(
      (call) =>
        call.table === 'game_sessions' &&
        call.selection.includes('participants:session_participants'),
    );
    expect(pageCalls).toHaveLength(9);
    const undatedCounts = calls.filter(
      (call) =>
        call.table === 'game_sessions' &&
        call.selection === 'game_session_id' &&
        call.filters.some(
          ([op, column]) => op === 'is' && column === 'schedule_date',
        ),
    );
    expect(undatedCounts).toHaveLength(6);
    expect(undatedCounts.every((call) => call.range === undefined)).toBe(true);
    expect(
      pageCalls.every((call) => call.range?.[0] === 0 && call.range?.[1] === 2),
    ).toBe(true);
    const idFilters = calls.flatMap((call) =>
      call.filters.filter(
        ([op, column]) =>
          op === 'in' &&
          (column === 'game_session_id' || column === 'session_id'),
      ),
    );
    expect(
      idFilters.some(([, , ids]) => Array.isArray(ids) && ids.length === 100),
    ).toBe(true);
    expect(
      idFilters.every(([, , ids]) => Array.isArray(ids) && ids.length <= 100),
    ).toBe(true);
  });

  it('分割された履歴を日付の昇順と降順で統合し、NULLは末尾に置く', async () => {
    data.game_sessions = Array.from({ length: 205 }, (_, index) => {
      const id = `h${String(index).padStart(3, '0')}`;
      const date = [98, 101, 202].includes(index)
        ? null
        : [0, 99, 100].includes(index)
          ? '2026-11-01'
          : '2026-11-02';
      const created = [1, 100, 200].includes(index)
        ? '2027-01-01'
        : '2026-01-01';
      return session(id, 'COMPLETED', date, true, created);
    });
    const ascending = await getHistorySessions(
      'viewer',
      [],
      [],
      [],
      'date_asc',
      2,
      1,
    );
    const descending = await getHistorySessions(
      'viewer',
      [],
      [],
      [],
      'date_desc',
      2,
      0,
    );
    const nullPage = await getHistorySessions(
      'viewer',
      [],
      [],
      [],
      'date_desc',
      2,
      202,
    );
    expect(ascending.success && ascending.data).toMatchObject({
      totalCount: 205,
      sessions: [{ gameSessionId: 'h099' }, { gameSessionId: 'h100' }],
    });
    expect(descending.success && descending.data).toMatchObject({
      totalCount: 205,
      sessions: [{ gameSessionId: 'h001' }, { gameSessionId: 'h200' }],
    });
    expect(nullPage.success && nullPage.data).toMatchObject({
      totalCount: 205,
      sessions: [{ gameSessionId: 'h098' }, { gameSessionId: 'h101' }],
    });
    const idFilters = calls.flatMap((call) =>
      call.filters.filter(
        ([op, column]) =>
          op === 'in' &&
          (column === 'game_session_id' || column === 'session_id'),
      ),
    );
    expect(
      idFilters.every(([, , ids]) => Array.isArray(ids) && ids.length <= 100),
    ).toBe(true);
  });

  it('履歴は主催と確定参加を対象にし、表示と同じ役割で絞る', async () => {
    data.game_sessions = [
      session('host', 'COMPLETED', null, true),
      session('both', 'CANCELLED', null, true),
      session('host-pending', 'COMPLETED', null, true),
      {
        ...session('keeper-id', 'COMPLETED', null),
        keeper_id: 'viewer',
      },
      session('keeper-member', 'COMPLETED', null),
      session('player', 'COMPLETED', null),
      session('spectator', 'COMPLETED', null),
      session('pending', 'COMPLETED', null),
      session('withdrawn', 'COMPLETED', null),
      session('upcoming', 'RECRUITING', null),
    ];
    data.session_participants = [
      participant('both'),
      participant('host-pending', 'KEEPER', 'PENDING'),
      participant('keeper-id'),
      participant('keeper-member', 'KEEPER'),
      participant('player'),
      participant('spectator', 'SPECTATOR'),
      participant('pending', 'PLAYER', 'PENDING'),
      participant('withdrawn', 'PLAYER', 'WITHDRAWN'),
      participant('upcoming'),
    ];
    const all = await getHistorySessions('viewer');
    const keeper = await getHistorySessions('viewer', ['keeper']);
    const player = await getHistorySessions('viewer', ['player']);
    const spectator = await getHistorySessions('viewer', ['spectator']);
    const both = await getHistorySessions('viewer', ['keeper', 'player']);
    const ids = (result: typeof all) =>
      result.success
        ? result.data.sessions.map((row) => row.gameSessionId)
        : [];
    expect(ids(all)).toEqual([
      'both',
      'host',
      'host-pending',
      'keeper-id',
      'keeper-member',
      'player',
      'spectator',
    ]);
    expect(ids(keeper)).toEqual(['keeper-id', 'keeper-member']);
    expect(ids(player)).toEqual(['both', 'player']);
    expect(ids(spectator)).toEqual(['spectator']);
    expect(ids(both)).toEqual(['both', 'keeper-id', 'keeper-member', 'player']);
    expect(keeper.success && keeper.data.sessions).toMatchObject([
      { myRole: 'KEEPER', isHost: true, isOrganizer: false },
      { myRole: 'KEEPER', isHost: false, isOrganizer: false },
    ]);
    expect(
      all.success &&
        all.data.sessions.find((row) => row.gameSessionId === 'host'),
    ).toMatchObject({
      isHost: true,
      isOrganizer: true,
      myRole: null,
      myParticipantStatus: null,
    });
    expect(
      all.success &&
        all.data.sessions.find((row) => row.gameSessionId === 'host-pending'),
    ).toMatchObject({
      isHost: true,
      myRole: null,
      myParticipantStatus: 'PENDING',
    });
  });

  it('履歴のシステムと状態を組み合わせてページング前に絞る', async () => {
    const systemSession = (id: string, phase: string, systemId: string) => {
      const row = session(id, phase, null, true);
      return {
        ...row,
        scenario: { ...row.scenario, scenario_system_id: systemId },
      };
    };
    data.game_sessions = [
      systemSession('system-a-completed', 'COMPLETED', 'system-a'),
      systemSession('system-a-cancelled', 'CANCELLED', 'system-a'),
      systemSession('system-b-cancelled', 'CANCELLED', 'system-b'),
      { ...session('no-system', 'CANCELLED', null, true), scenario: null },
    ];

    const result = await getHistorySessions(
      'viewer',
      [],
      ['cancelled'],
      ['system-a'],
      'date_desc',
      1,
    );

    expect(result.success && result.data).toMatchObject({
      totalCount: 1,
      sessions: [{ gameSessionId: 'system-a-cancelled' }],
    });
    expect(calls.some(({ table }) => table === 'scenarios')).toBe(false);
  });

  it('ページの確定参加者の顔と、完了セッションの確定日程の合計分を返す', async () => {
    data.game_sessions = [
      session('played', 'COMPLETED', '2026-11-03', true),
      session('cancelled', 'CANCELLED', '2026-11-02', true),
      session('no-blocks', 'COMPLETED', '2026-11-01', true),
      session('next-page', 'COMPLETED', null, true),
    ];
    data.session_participants = [
      {
        ...participant('played', 'SPECTATOR'),
        user_id: 'b',
        user: { nickname: '観戦者', image: null },
      },
      {
        ...participant('played', 'KEEPER'),
        user_id: 'a',
        user: { nickname: 'GM', image: '/gm.png' },
      },
      participant('played', 'PLAYER', 'PENDING'),
      { ...participant('played', 'PLAYER', 'WITHDRAWN'), user_id: 'c' },
      { ...participant('next-page'), user_id: 'd' },
    ];
    data.game_schedule_time_blocks = [
      {
        game_schedule_time_block_id: '1',
        session_id: 'played',
        start_at: '2026-11-03T10:00:00Z',
        end_at: '2026-11-03T11:00:00Z',
      },
      {
        game_schedule_time_block_id: '2',
        session_id: 'played',
        start_at: '2026-11-03T12:00:00Z',
        end_at: '2026-11-03T13:30:00Z',
      },
      {
        game_schedule_time_block_id: '3',
        session_id: 'cancelled',
        start_at: '2026-11-02T10:00:00Z',
        end_at: '2026-11-02T11:00:00Z',
      },
    ];

    const result = await getHistorySessions(
      'viewer',
      [],
      [],
      [],
      'date_desc',
      3,
    );

    expect(result.success && result.data).toMatchObject({
      totalCount: 4,
      sessions: [
        {
          gameSessionId: 'played',
          participants: [
            { userId: 'a', nickname: 'GM', image: '/gm.png' },
            { userId: 'b', nickname: '観戦者', image: null },
          ],
          durationMinutes: 150,
        },
        { gameSessionId: 'cancelled', participants: [], durationMinutes: null },
        { gameSessionId: 'no-blocks', participants: [], durationMinutes: null },
      ],
    });
    const participantQueries = calls.filter(
      ({ table, selection }) =>
        table === 'session_participants' && selection.includes('user:'),
    );
    expect(participantQueries.map(({ filters }) => filters)).toEqual([
      [
        ['in', 'session_id', ['played', 'cancelled', 'no-blocks']],
        ['eq', 'participant_status', 'CONFIRMED'],
      ],
    ]);
  });

  it('確定枠と日程の要約から候補を拾い、範囲内の枠と閲覧者の役割をセッションごとに返す', async () => {
    data.game_sessions = [
      session('later', 'RECRUITING', '2026-10-01'),
      {
        ...session('both', 'RECRUITING', '2026-11-30'),
        keeper_id: 'viewer',
        schedule_phase: 'CONFIRMED',
        scenario: { name: 'Scenario', system: { name: 'System' } },
      },
      {
        ...session('fallback', 'RECRUITING', '2026-12-01T20:00:00+00:00', true),
        scenario: null,
      },
      session('outside', 'RECRUITING', '2026-12-06T16:00:00+00:00', true),
    ];
    data.session_participants = [participant('both'), participant('later')];
    data.game_schedule_time_blocks = [
      {
        game_schedule_time_block_id: '1',
        session_id: 'later',
        start_at: '2026-10-01T10:00:00.000Z',
        end_at: '2026-10-01T11:00:00.000Z',
      },
      {
        game_schedule_time_block_id: '2',
        session_id: 'later',
        start_at: '2026-11-30T14:00:00.000Z',
        end_at: '2026-11-30T15:00:00.000Z',
      },
      {
        game_schedule_time_block_id: '3',
        session_id: 'both',
        start_at: '2026-11-30T12:00:00.000Z',
        end_at: '2026-12-01T16:00:00.000Z',
      },
      {
        game_schedule_time_block_id: '4',
        session_id: 'both',
        start_at: '2026-12-06T15:00:00.000Z',
        end_at: '2026-12-06T16:00:00.000Z',
      },
      {
        game_schedule_time_block_id: '5',
        session_id: 'outside',
        start_at: '2026-12-06T16:00:00.000Z',
        end_at: '2026-12-06T17:00:00.000Z',
      },
    ];
    const result = await getCalendarSessions('viewer', 2026, 11);
    expect(result.success && result.data.sessions).toMatchObject([
      {
        gameSessionId: 'both',
        schedulePhase: 'CONFIRMED',
        scheduleDate: '2026-11-30',
        scenario: { name: 'Scenario', system: { name: 'System' } },
        scheduleTimeBlocks: [
          {
            startAt: '2026-11-30T12:00:00.000Z',
            endAt: '2026-12-01T16:00:00.000Z',
          },
        ],
        myRole: 'KEEPER',
        isOrganizer: false,
        isHost: true,
      },
      {
        gameSessionId: 'fallback',
        scheduleDate: '2026-12-01T20:00:00+00:00',
        scenario: null,
        scheduleTimeBlocks: [],
        myRole: null,
        isOrganizer: true,
        isHost: true,
      },
      {
        gameSessionId: 'later',
        scheduleDate: '2026-10-01',
        scheduleTimeBlocks: [
          {
            startAt: '2026-11-30T14:00:00.000Z',
            endAt: '2026-11-30T15:00:00.000Z',
          },
        ],
        myRole: 'PLAYER',
        isOrganizer: false,
        isHost: false,
      },
    ]);
    const overlap = calls.find(
      (call) =>
        call.table === 'game_schedule_time_blocks' &&
        call.selection.includes('game_schedule_time_block_id'),
    );
    expect(overlap?.filters).toEqual(
      expect.arrayContaining([
        ['lt', 'start_at', '2026-12-06T15:00:00.000Z'],
        ['gt', 'end_at', '2026-10-25T15:00:00.000Z'],
      ]),
    );
  });

  it('確定枠の無い日程も、カレンダーの範囲を日本時間の日の始まりで区切る', async () => {
    data.game_sessions = [
      session('前日の終わり', 'RECRUITING', '2026-10-25T14:59:00.000Z', true),
      session('初日の0時', 'RECRUITING', '2026-10-25T15:00:00.000Z', true),
      session('最終日の終わり', 'RECRUITING', '2026-12-06T14:59:00.000Z', true),
      session('翌日の0時', 'RECRUITING', '2026-12-06T15:00:00.000Z', true),
    ];

    const result = await getCalendarSessions('viewer', 2026, 11);

    if (!result.success) throw result.error;
    expect(
      result.data.sessions.map(({ gameSessionId }) => gameSessionId).toSorted(),
    ).toEqual(['初日の0時', '最終日の終わり']);
  });

  it('クエリ失敗を空一覧として扱わず、公開結果から内部の列を除く', async () => {
    data.game_sessions = [session('host', 'RECRUITING', '2026-11-01', true)];
    failTable = 'session_participants';
    const failed = await getUpcomingSessions('viewer');
    expect(failed.success).toBe(false);
    if (!failed.success) expect(failed.error.message).toBe('query failed');
    failTable = '';
    const result = await searchPublicSessions({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sessions).toHaveLength(1);
      expect(result.data.sessions[0]).not.toHaveProperty('gmMemo');
      expect(result.data.sessions[0]).not.toHaveProperty('createdById');
    }
    const selection = calls.find(
      (call) =>
        call.table === 'game_sessions' &&
        call.selection.includes('max_participant_count'),
    )?.selection;
    expect(selection).not.toContain('gm_memo');
    expect(selection).toContain('created_by_id');
  });
});

describe('getCalendarAvailability', () => {
  const startAt = '2026-11-14T13:00:00.000Z';
  const endAt = '2026-11-14T17:00:00.000Z';
  const block = (id: string, sessionId: string) => ({
    availability_time_block_id: id,
    session_id: sessionId,
    user_id: 'viewer',
    start_at: startAt,
    end_at: endAt,
  });

  it(
    '閲覧範囲のうち調整中で開催前の卓に自分が出した、範囲と重なるスケジュールを返す',
    {
      meta: {
        criteria: ['sessions.list.calendar.availability-adjusting-only'],
      },
    },
    async () => {
      data.game_sessions = [
        session('hosting', 'PREPARATION', null, true),
        session('participating', 'RECRUITING', null),
        {
          ...session('confirmed', 'PREPARATION', null, true),
          schedule_phase: 'CONFIRMED',
        },
        session('completed', 'COMPLETED', null, true),
        session('outside-scope', 'PREPARATION', null),
      ];
      data.session_participants = [
        participant('participating'),
        participant('outside-scope', 'PLAYER', 'WITHDRAWN'),
      ];
      const rangeStart = '2026-10-25T15:00:00.000Z';
      const rangeEnd = '2026-12-06T15:00:00.000Z';
      const previousDay = '2026-10-25T14:00:00.000Z';
      const overlapsStart = '2026-10-25T16:00:00.000Z';
      data.session_availability_time_blocks = [
        block('03', 'hosting'),
        block('02', 'participating'),
        {
          ...block('01', 'participating'),
          start_at: previousDay,
          end_at: overlapsStart,
        },
        { ...block('04', 'hosting'), user_id: 'other' },
        block('05', 'confirmed'),
        block('06', 'completed'),
        block('07', 'outside-scope'),
        {
          ...block('08', 'hosting'),
          start_at: previousDay,
          end_at: rangeStart,
        },
        {
          ...block('09', 'hosting'),
          start_at: rangeEnd,
          end_at: '2026-12-06T16:00:00.000Z',
        },
      ];

      expect(await getCalendarAvailability('viewer', 2026, 11)).toEqual({
        success: true,
        data: {
          blocks: [
            {
              gameSessionId: 'participating',
              sessionName: 'participating',
              startAt: previousDay,
              endAt: overlapsStart,
            },
            {
              gameSessionId: 'participating',
              sessionName: 'participating',
              startAt,
              endAt,
            },
            {
              gameSessionId: 'hosting',
              sessionName: 'hosting',
              startAt,
              endAt,
            },
          ],
        },
      });
    },
  );

  it('ID の分割とページ送りをまたいで開始時刻とブロック ID の順に返す', async () => {
    data.game_sessions = Array.from({ length: 101 }, (_, index) =>
      session(String(index).padStart(3, '0'), 'PREPARATION', null, true),
    );
    data.session_availability_time_blocks = [
      ...Array.from({ length: 1001 }, (_, index) =>
        block(String(index + 1).padStart(4, '0'), '000'),
      ),
      block('0000', '100'),
    ];

    const result = await getCalendarAvailability('viewer', 2026, 11);
    expect(result.success && result.data.blocks).toHaveLength(1002);
    expect(result.success && result.data.blocks[0]?.gameSessionId).toBe('100');
    expect(
      calls
        .filter(({ table }) => table === 'session_availability_time_blocks')
        .map(({ range }) => range),
    ).toEqual([
      [0, 999],
      [1000, 1999],
      [0, 999],
    ]);
  });

  it('範囲内にスケジュールがなければ空配列を返す', async () => {
    data.game_sessions = [session('hosting', 'PREPARATION', null, true)];
    data.session_availability_time_blocks = [block('01', 'hosting')];

    expect(await getCalendarAvailability('viewer', 2026, 9)).toEqual({
      success: true,
      data: { blocks: [] },
    });
  });

  it('閲覧範囲が空ならスケジュールを問い合わせない', async () => {
    expect(await getCalendarAvailability('viewer', 2026, 11)).toEqual({
      success: true,
      data: { blocks: [] },
    });
    expect(calls.map(({ table }) => table)).not.toContain(
      'session_availability_time_blocks',
    );
  });

  it('表示月が不正なら問い合わせ前にエラーを返す', async () => {
    expect(await getCalendarAvailability('viewer', 2026, 13)).toEqual({
      success: false,
      error: new Error('表示月が不正です'),
    });
    expect(calls).toEqual([]);
  });

  it.each([
    'session_participants',
    'session_availability_time_blocks',
  ])('%s のクエリ失敗をエラーとして返す', async (table) => {
    data.game_sessions = [session('hosting', 'PREPARATION', null, true)];
    failTable = table;

    expect(await getCalendarAvailability('viewer', 2026, 11)).toEqual({
      success: false,
      error: new Error('query failed'),
    });
  });
});
