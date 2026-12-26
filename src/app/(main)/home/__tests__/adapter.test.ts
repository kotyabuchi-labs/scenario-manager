import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getHomeTodos,
  getNewScenarios,
  getRecentActivity,
  getSessionDatesForRange,
  getUpcomingSessions,
} from '../adapter';

import { createDbClient } from '@/lib/supabase/server';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

const mockDbFetch = () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://supabase.example.test', 'test-key', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch },
    }),
  );
  return fetch;
};

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(createDbClient).mockReset();
});

describe('getHomeTodos', () => {
  const queryKind = (query: URLSearchParams) => {
    const select = query.get('select') ?? '';
    if (select.includes('pending_applications:')) return 'applications';
    if (select.includes('participant:')) return 'participating';
    if (select.includes('submission:')) return 'submitted';
    return 'hosted';
  };

  const session = (id: string) => ({ game_session_id: id, session_name: id });

  it('完了・中止した卓を除外し、調整中の卓だけをスケジュール提出の対象にする', async () => {
    // いずれも主催かつ確定参加で、参加申請が1件あり、本人は未提出。
    const sessions = [
      { id: 'active', phase: 'PREPARATION', schedule: 'ADJUSTING' },
      { id: 'completed', phase: 'COMPLETED', schedule: 'ADJUSTING' },
      { id: 'cancelled', phase: 'CANCELLED', schedule: 'ADJUSTING' },
      { id: 'fixed', phase: 'PREPARATION', schedule: 'CONFIRMED' },
    ];
    mockDbFetch().mockImplementation(async (request) => {
      const query = new URL(String(request)).searchParams;
      const kind = queryKind(query);
      if (kind === 'submitted') return Response.json([]);

      const rows = sessions
        .filter(
          ({ phase }) =>
            !query.getAll('session_phase').includes(`neq.${phase}`),
        )
        .filter(
          ({ schedule }) =>
            !query.has('schedule_phase') ||
            query.get('schedule_phase') === `eq.${schedule}`,
        )
        .map(({ id }) =>
          kind === 'applications'
            ? {
                ...session(id),
                pending_applications: [{ user_id: 'applicant' }],
              }
            : session(id),
        );
      return Response.json(rows);
    });

    expect(await getHomeTodos('viewer')).toMatchObject({
      success: true,
      data: [
        { kind: 'application', gameSessionId: 'active', pendingCount: 1 },
        { kind: 'application', gameSessionId: 'fixed', pendingCount: 1 },
        { kind: 'availability', gameSessionId: 'active' },
      ],
    });
  });

  it('作成者またはキーパーの卓に未処理の申請があれば、卓ごとに件数を返す', async () => {
    mockDbFetch().mockImplementation(async (request) => {
      const query = new URL(String(request)).searchParams;
      if (queryKind(query) !== 'applications') return Response.json([]);

      const sessions = [
        {
          id: 'created',
          createdBy: 'viewer',
          keeper: 'other',
          statuses: ['PENDING', 'CONFIRMED', 'PENDING'],
        },
        {
          id: 'kept',
          createdBy: 'other',
          keeper: 'viewer',
          statuses: ['PENDING'],
        },
        {
          id: 'no-pending',
          createdBy: 'viewer',
          keeper: 'viewer',
          statuses: ['CONFIRMED'],
        },
        {
          id: 'not-hosted',
          createdBy: 'other',
          keeper: 'other',
          statuses: ['PENDING'],
        },
      ];
      const rows = sessions.flatMap(({ id, createdBy, keeper, statuses }) => {
        const owners = query.get('or') ?? '';
        const isHosted =
          owners.includes(`created_by_id.eq.${createdBy}`) ||
          owners.includes(`keeper_id.eq.${keeper}`);
        if (!isHosted) return [];

        const applications = statuses
          .filter(
            (status) =>
              query.get('pending_applications.participant_status') ===
              `eq.${status}`,
          )
          .map((_, index) => ({ user_id: `applicant-${index}` }));
        if (
          applications.length === 0 &&
          query.get('select')?.includes('session_participants!inner(')
        ) {
          return [];
        }
        return [
          {
            game_session_id: id,
            session_name: id,
            created_by_id: createdBy,
            keeper_id: keeper,
            pending_applications: applications,
          },
        ];
      });
      return Response.json(rows);
    });

    expect(await getHomeTodos('viewer')).toEqual({
      success: true,
      data: [
        {
          kind: 'application',
          gameSessionId: 'created',
          sessionName: 'created',
          pendingCount: 2,
          isHost: true,
          isKeeper: false,
        },
        {
          kind: 'application',
          gameSessionId: 'kept',
          sessionName: 'kept',
          pendingCount: 1,
          isHost: false,
          isKeeper: true,
        },
      ],
    });
  });

  it('主催卓と確定参加卓を合わせ、本人が未提出の卓だけを重複なく返す', async () => {
    const memberships = [
      { id: 'player', user: 'viewer', status: 'CONFIRMED' },
      { id: 'both', user: 'viewer', status: 'CONFIRMED' },
      { id: 'submitted-player', user: 'viewer', status: 'CONFIRMED' },
      { id: 'pending', user: 'viewer', status: 'PENDING' },
      { id: 'unrelated', user: 'other', status: 'CONFIRMED' },
    ];
    const submissions = [
      { id: 'submitted-host', user: 'viewer' },
      { id: 'submitted-player', user: 'viewer' },
      { id: 'player', user: 'other' },
    ];
    mockDbFetch().mockImplementation(async (request) => {
      const query = new URL(String(request)).searchParams;
      switch (queryKind(query)) {
        case 'applications':
          return Response.json([]);
        case 'hosted':
          // created と kept には本人の参加者行がない。
          expect(query.get('or')).toBe(
            '(created_by_id.eq.viewer,keeper_id.eq.viewer)',
          );
          return Response.json(
            ['created', 'kept', 'both', 'submitted-host'].map(session),
          );
        case 'participating':
          expect(query.get('select')).toContain(
            'participant:session_participants!inner(',
          );
          return Response.json(
            memberships
              .filter(
                ({ user, status }) =>
                  query.get('participant.user_id') === `eq.${user}` &&
                  query.get('participant.participant_status') ===
                    `eq.${status}`,
              )
              .map(({ id }) => session(id)),
          );
        case 'submitted':
          expect(query.get('select')).toContain(
            'submission:session_availability_time_blocks!inner(',
          );
          return Response.json(
            submissions
              .filter(
                ({ user }) => query.get('submission.user_id') === `eq.${user}`,
              )
              .map(({ id }) => ({ game_session_id: id })),
          );
      }
    });

    expect(await getHomeTodos('viewer')).toEqual({
      success: true,
      data: ['player', 'kept', 'created', 'both'].map((id) => ({
        kind: 'availability',
        gameSessionId: id,
        sessionName: id,
      })),
    });
  });

  it(
    '再調整中に、前に提出した時間帯がすべて過ぎている人には、提出待ちとして返す',
    { meta: { criteria: ['sessions.schedule.reschedule.home-todo'] } },
    async () => {
      const rescheduledAt = '2026-11-02T00:00:00Z';
      const past = '2000-01-01T00:00:00Z';
      const future = '2999-01-01T00:00:00Z';
      const submissions = [
        { id: 'past', rescheduled: rescheduledAt, end: past },
        { id: 'future', rescheduled: rescheduledAt, end: future },
        { id: 'first-time', rescheduled: null, end: past },
      ];
      mockDbFetch().mockImplementation(async (request) => {
        const query = new URL(String(request)).searchParams;
        switch (queryKind(query)) {
          case 'participating':
            return Response.json(submissions.map(({ id }) => session(id)));
          case 'submitted':
            // 1件だけ取るので、いちばん遅く終わる時間帯で決める
            expect(query.get('submission.order')).toBe('end_at.desc');
            return Response.json(
              submissions.map(({ id, rescheduled, end }) => ({
                game_session_id: id,
                rescheduled_at: rescheduled,
                submission: [{ end_at: end }],
              })),
            );
          default:
            return Response.json([]);
        }
      });

      expect(await getHomeTodos('viewer')).toEqual({
        success: true,
        data: [
          { kind: 'availability', gameSessionId: 'past', sessionName: 'past' },
        ],
      });
    },
  );

  it.each([
    'applications',
    'hosted',
    'participating',
    'submitted',
  ])('%sの取得に失敗した場合はエラーを返す', async (failedQuery) => {
    mockDbFetch().mockImplementation(async (request) =>
      queryKind(new URL(String(request)).searchParams) === failedQuery
        ? Response.json({ message: 'タスクの取得失敗' }, { status: 403 })
        : Response.json([]),
    );

    expect(await getHomeTodos('viewer')).toEqual({
      success: false,
      error: new Error('タスクの取得失敗'),
    });
  });
});

const sessionRow = (id: string) => ({
  game_session_id: id,
  session_name: id,
  session_phase: 'PREPARATION',
  schedule_phase: 'CONFIRMED',
  created_by_id: 'other',
  keeper_id: 'other',
  schedule_date: '2026-11-30',
  scenario: null,
  schedule_blocks: [],
});

describe('getUpcomingSessions', () => {
  it('辞退を除いた参加セッションと主催セッションを取得し、主催とGMを区別する', async () => {
    const memberships = [
      { session_id: 'player', participant_type: 'PLAYER', status: 'CONFIRMED' },
      { session_id: 'guest', participant_type: 'SPECTATOR', status: 'PENDING' },
      { session_id: 'keeper', participant_type: 'PLAYER', status: 'CONFIRMED' },
      {
        session_id: 'withdrawn',
        participant_type: 'PLAYER',
        status: 'WITHDRAWN',
      },
      { session_id: 'finished', phase: 'COMPLETED', status: 'CONFIRMED' },
      { session_id: 'cancelled', phase: 'CANCELLED', status: 'CONFIRMED' },
    ];
    const fetch = mockDbFetch()
      .mockImplementationOnce(async (request) => {
        const query = new URL(String(request)).searchParams;
        return Response.json(
          memberships.filter(
            ({ status, phase }) =>
              query.get('participant_status') !== `neq.${status}` &&
              !query.getAll('session.session_phase').includes(`neq.${phase}`),
          ),
        );
      })
      .mockResolvedValueOnce(
        Response.json([
          { ...sessionRow('host'), created_by_id: 'viewer' },
          { ...sessionRow('keeper'), keeper_id: 'viewer' },
          sessionRow('player'),
          sessionRow('guest'),
        ]),
      );

    const result = await getUpcomingSessions('viewer', '2026-11-30');

    const requests = fetch.mock.calls.map(([url]) => new URL(String(url)));
    expect(requests.map(({ pathname }) => pathname)).toEqual([
      '/rest/v1/session_participants',
      '/rest/v1/game_sessions',
    ]);
    const membership = requests[0]?.searchParams;
    expect(membership?.get('select')).toBe(
      'session_id,participant_type,session:game_sessions!inner(session_phase)',
    );
    expect(membership?.getAll('session.session_phase')).toEqual([
      'neq.COMPLETED',
      'neq.CANCELLED',
    ]);
    expect(membership?.get('user_id')).toBe('eq.viewer');
    expect(membership?.get('participant_status')).toBe('neq.WITHDRAWN');
    const sessions = requests[1]?.searchParams;
    expect(sessions?.get('or')).toBe(
      '(created_by_id.eq.viewer,keeper_id.eq.viewer,game_session_id.in.(player,guest,keeper))',
    );
    expect(sessions?.getAll('session_phase')).toEqual([
      'neq.COMPLETED',
      'neq.CANCELLED',
    ]);
    expect(sessions?.get('limit')).toBe('200');
    expect(result).toMatchObject({
      success: true,
      data: {
        totalCount: 4,
        sessions: [
          { gameSessionId: 'host', isHost: true, role: null },
          { gameSessionId: 'keeper', isHost: false, role: 'KEEPER' },
          { gameSessionId: 'player', isHost: false, role: 'PLAYER' },
          { gameSessionId: 'guest', isHost: false, role: 'SPECTATOR' },
        ],
      },
    });
  });

  it('JSTの今日以降に絞った総数と、開始時刻順の先頭4件を返す', async () => {
    vi.setSystemTime(new Date('2026-11-29T15:30:00Z'));
    const tomorrow = {
      start_at: '2026-12-01T10:00:00+09:00',
      end_at: '2026-12-01T12:00:00+09:00',
    };
    const midnight = {
      start_at: '2026-11-29T15:30:00Z',
      end_at: '2026-11-29T19:00:00Z',
    };
    const yesterday = {
      start_at: '2026-11-29T14:00:00Z',
      end_at: '2026-11-29T14:30:00Z',
    };
    const rows = [
      { ...sessionRow('undated'), schedule_date: null },
      {
        // 再調整中に残した、今日の早い時刻に遊んだ日
        ...sessionRow('rescheduled'),
        schedule_phase: 'ADJUSTING',
        schedule_date: null,
        schedule_blocks: [midnight],
      },
      { ...sessionRow('old-summary'), schedule_date: '2026-11-29' },
      {
        ...sessionRow('old-confirmed'),
        schedule_date: '2026-12-01',
        schedule_blocks: [yesterday],
      },
      { ...sessionRow('tomorrow'), schedule_blocks: [tomorrow] },
      sessionRow('time-undecided'),
      { ...sessionRow('evening'), schedule_date: '2026-11-30T18:00:00' },
      { ...sessionRow('morning'), schedule_date: '2026-11-30T10:00:00' },
      {
        ...sessionRow('midnight'),
        scenario: {
          system: { name: 'エモクロアTRPG', color: 'oklch(0.674 0.103 153)' },
        },
        schedule_date: '2026-11-29',
        schedule_blocks: [tomorrow, yesterday, midnight],
      },
    ];
    const fetch = mockDbFetch()
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(
        Response.json(rows.map((row) => ({ ...row, created_by_id: 'viewer' }))),
      );

    const result = await getUpcomingSessions('viewer');

    const query = new URL(String(fetch.mock.calls[1]?.[0])).searchParams;
    expect(query.get('or')).toBe(
      '(created_by_id.eq.viewer,keeper_id.eq.viewer)',
    );
    expect(result).toMatchObject({
      success: true,
      data: {
        totalCount: 5,
        hasMore: false,
        sessions: [
          {
            gameSessionId: 'midnight',
            systemName: 'エモクロアTRPG',
            systemColor: 'oklch(0.674 0.103 153)',
            isHost: true,
            role: null,
            schedule: {
              date: '2026-11-30',
              startTime: '00:30',
              endTime: '04:00',
            },
          },
          {
            gameSessionId: 'morning',
            schedule: { startTime: '10:00', endTime: null },
          },
          {
            gameSessionId: 'evening',
            schedule: { startTime: '18:00', endTime: null },
          },
          { gameSessionId: 'time-undecided', schedule: { startTime: null } },
        ],
      },
    });
  });

  it('候補が上限に達したら、日程で絞った件数と上限到達を返す', async () => {
    const rows = Array.from({ length: 200 }, (_, index) => ({
      ...sessionRow(String(index)),
      created_by_id: 'viewer',
      schedule_date: index < 7 ? '2026-12-01' : '2026-11-29',
    }));
    mockDbFetch()
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json(rows));

    const result = await getUpcomingSessions('viewer', '2026-11-30');
    expect(result).toMatchObject({
      success: true,
      data: { totalCount: 7, hasMore: true },
    });
    if (result.success) expect(result.data.sessions).toHaveLength(4);
  });

  it.each([
    'session_participants',
    'game_sessions',
  ])('%sの取得に失敗した場合はエラーを返す', async (table) => {
    const fetch = mockDbFetch().mockImplementation(async (request) =>
      new URL(String(request)).pathname === `/rest/v1/${table}`
        ? Response.json({ message: '予定の取得失敗' }, { status: 403 })
        : Response.json([]),
    );

    expect(await getUpcomingSessions('viewer', '2026-11-30')).toEqual({
      success: false,
      error: new Error('予定の取得失敗'),
    });
    expect(fetch).toHaveBeenCalledTimes(
      table === 'session_participants' ? 1 : 2,
    );
  });
});

describe('getSessionDatesForRange', () => {
  const start = '2026-12-01';
  const end = '2027-03-01';

  it('参加と主催の日程を指定範囲で取得し、同じセッションは1件にまとめる', async () => {
    const session = (id: string) => ({
      game_session_id: id,
      session_name: id,
      schedule_date: '2027-01-15',
    });
    const fetch = mockDbFetch().mockImplementation(async (request) => {
      const { pathname } = new URL(String(request));
      return pathname.endsWith('/session_participants')
        ? Response.json([
            { session: session('both') },
            { session: session('player') },
          ])
        : Response.json([session('both'), session('host')]);
    });

    const result = await getSessionDatesForRange('viewer', start, end);

    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [request] of fetch.mock.calls) {
      const { pathname, searchParams } = new URL(String(request));
      const participant = pathname.endsWith('/session_participants');
      const dateKey = participant ? 'session.schedule_date' : 'schedule_date';
      expect(searchParams.getAll(dateKey)).toEqual([
        `gte.${start}`,
        `lt.${end}`,
      ]);
      if (participant) {
        expect(searchParams.get('select')).toContain(
          'session:game_sessions!inner(',
        );
        expect(searchParams.get('user_id')).toBe('eq.viewer');
        expect(searchParams.get('participant_status')).toBe('neq.WITHDRAWN');
      } else {
        expect(searchParams.get('or')).toBe(
          '(keeper_id.eq.viewer,created_by_id.eq.viewer)',
        );
      }
    }
    if (!result.success) throw result.error;
    expect(result.data).toHaveLength(3);
    expect(result.data).toEqual(
      expect.arrayContaining(
        ['both', 'host', 'player'].map((id) => ({
          sessionId: id,
          sessionName: id,
          scheduleDate: '2027-01-15',
        })),
      ),
    );
  });

  it.each([
    'session_participants',
    'game_sessions',
  ])('%s の取得に失敗したときは空の日程を返さない', async (table) => {
    mockDbFetch().mockImplementation(async (request) =>
      new URL(String(request)).pathname.endsWith(`/${table}`)
        ? Response.json({ message: '日程の取得失敗' }, { status: 403 })
        : Response.json([]),
    );
    expect(await getSessionDatesForRange('viewer', start, end)).toEqual({
      success: false,
      error: new Error('日程の取得失敗'),
    });
  });
});

describe('getNewScenarios', () => {
  it('作成日時の降順で4件取得する', async () => {
    const fetch = mockDbFetch().mockResolvedValueOnce(Response.json([]));

    expect(await getNewScenarios()).toEqual({ success: true, data: [] });

    const query = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(query.pathname).toBe('/rest/v1/scenarios');
    expect(query.searchParams.get('select')).toBe(
      'scenarioId:scenario_id,name,description,scenarioImageUrl:scenario_image_url,' +
        'minPlayer:min_player,maxPlayer:max_player,minPlaytime:min_playtime,maxPlaytime:max_playtime,' +
        'system:scenario_systems(name,color),scenarioTags:scenario_tags(tag:tags(tagId:tag_id,name,color))',
    );
    expect(query.searchParams.get('order')).toBe('created_at.desc');
    expect(query.searchParams.get('limit')).toBe('4');
  });
});

describe('getRecentActivity', () => {
  it('4種類を各5件取得し、全体を切り詰めずに日時の降順で返す', async () => {
    const timestamp = (day: number) =>
      new Date(Date.UTC(2026, 10, day)).toISOString();
    const indices = [0, 1, 2, 3, 4];
    const fetch = mockDbFetch().mockImplementation(async (request) => {
      const { pathname } = new URL(String(request));
      switch (pathname) {
        case '/rest/v1/session_participants':
          return Response.json(
            indices.map((index) => ({
              user_id: `user-${index}`,
              user: { nickname: 'みなと' },
              session_id: 'session',
              session: { session_name: '深海卓' },
              applied_at: timestamp(20 - index).slice(0, -1),
              participant_status: index === 1 ? 'PENDING' : 'CONFIRMED',
            })),
          );
        case '/rest/v1/user_reviews':
          return Response.json(
            indices.map((index) => ({
              scenario: { name: '廃線ラストトレイン' },
              user_review_id: `review-${index}`,
              created_at: timestamp(10 - index),
            })),
          );
        case '/rest/v1/game_sessions':
          return Response.json(
            indices.map((index) => ({
              game_session_id: `completed-${index}`,
              session_name: '琥珀色の遺言状',
              completed_at: timestamp(25 - index),
              updated_at: timestamp(28),
            })),
          );
        case '/rest/v1/scenarios':
          return Response.json(
            indices.map((index) => ({
              scenario_id: `updated-${index}`,
              name: 'ひだまり喫茶の七不思議',
              updated_at: timestamp(15 - index),
            })),
          );
        default:
          throw new Error(`Unexpected request: ${pathname}`);
      }
    });

    const result = await getRecentActivity('viewer');

    const limitQueries = fetch.mock.calls.map(([url]) => new URL(String(url)));
    const participants = limitQueries.find(({ pathname }) =>
      pathname.endsWith('/session_participants'),
    )?.searchParams;
    expect(participants?.get('select')).toContain(
      'session:game_sessions!inner(session_name)',
    );
    expect(participants?.get('session.or')).toBe(
      '(keeper_id.eq.viewer,created_by_id.eq.viewer)',
    );
    const reviews = limitQueries.find(({ pathname }) =>
      pathname.endsWith('/user_reviews'),
    )?.searchParams;
    expect(reviews?.get('select')).toContain('scenario:scenarios!inner(name)');
    expect(reviews?.get('scenario.created_by_id')).toBe('eq.viewer');
    expect(
      limitQueries.map(({ pathname, searchParams }) => [
        pathname,
        searchParams.get('limit'),
        searchParams.get('order'),
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['/rest/v1/session_participants', '5', 'applied_at.desc'],
        ['/rest/v1/scenarios', '5', 'updated_at.desc'],
        [
          '/rest/v1/game_sessions',
          '5',
          'completed_at.desc.nullslast,updated_at.desc',
        ],
        ['/rest/v1/user_reviews', '5', 'created_at.desc'],
      ]),
    );
    expect(limitQueries).toHaveLength(4);
    if (!result.success) throw result.error;

    const { data } = result;
    expect(data.map(({ timestamp }) => timestamp)).toEqual(
      Array.from({ length: 20 }, (_, index) => timestamp(25 - index)),
    );
    expect(data[0]?.description).toBe(
      '「琥珀色の遺言状」が完了しました。感想を書きませんか',
    );
    expect(data[5]?.description).toBe('みなとさんが「深海卓」に参加しました');
    expect(data[6]?.description).toBe(
      'みなとさんが「深海卓」に参加を申請しました',
    );
    expect(data[10]?.description).toBe(
      'あなたの「ひだまり喫茶の七不思議」が更新されました',
    );
    expect(data[15]?.description).toBe(
      'あなたの「廃線ラストトレイン」に新しいレビューが付きました',
    );
  });

  it.each([
    'session_participants',
    'scenarios',
    'game_sessions',
    'user_reviews',
  ])('%sの取得に失敗したときはエラーを返す', async (table) => {
    mockDbFetch().mockImplementation(async (request) =>
      new URL(String(request)).pathname === `/rest/v1/${table}`
        ? Response.json({ message: '取得に失敗しました' }, { status: 403 })
        : Response.json([]),
    );
    expect(await getRecentActivity('viewer')).toEqual({
      success: false,
      error: new Error('取得に失敗しました'),
    });
  });
});
