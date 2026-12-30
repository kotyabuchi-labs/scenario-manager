import { afterEach, describe, expect, it, vi } from 'vitest';

import { searchPublicSessions } from '../adapter';

import { createDbClient } from '@/lib/supabase/server';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

describe('募集一覧の取得クエリ', () => {
  afterEach(() => {
    vi.mocked(createDbClient).mockReset();
  });

  const mockPublicSearch = () => {
    const session = {
      game_session_id: 'session-1',
      session_name: '港町の調査',
      session_description: '初めての方も参加できます。',
      is_beginner_friendly: true,
      session_phase: 'RECRUITING',
      scenario_id: 'scenario-1',
      created_at: '2026-11-01T00:00:00Z',
      max_participant_count: 4,
      remaining_seat_count: 2,
      created_by_id: 'creator-1',
      keeper_id: null,
      creator: { nickname: 'しおり' },
      scenario: {
        name: '霧に沈む街',
        system: { name: 'クトゥルフ神話TRPG', color: 'oklch(0.674 0.103 245)' },
      },
    };
    const requests: URL[] = [];
    const fetch: typeof globalThis.fetch = async (input) => {
      const url = new URL(input instanceof Request ? input.url : input);
      requests.push(url);
      if (url.pathname === '/rest/v1/game_sessions') {
        return Response.json([session], {
          headers: { 'content-range': '0-0/1' },
        });
      }
      if (url.pathname === '/rest/v1/session_participants') {
        return Response.json([]);
      }
      throw new Error(`想定外のリクエスト ${url.pathname}`);
    };
    vi.mocked(createDbClient).mockResolvedValue(
      createClient<Database>('https://supabase.test', 'test-key', {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch },
      }),
    );

    return requests;
  };

  it('募集文・作成者・GM未定・初心者歓迎を公開募集の一覧に返す', async () => {
    const requests = mockPublicSearch();

    const result = await searchPublicSessions({});

    expect(result).toMatchObject({
      success: true,
      data: {
        totalCount: 1,
        sessions: [
          {
            sessionDescription: '初めての方も参加できます。',
            systemColor: 'oklch(0.674 0.103 245)',
            isBeginnerFriendly: true,
            organizerName: 'しおり',
            isKeeperUndecided: true,
          },
        ],
      },
    });
    const query = requests[0]?.searchParams;
    const select = query?.get('select');
    expect(select).toContain('session_description,is_beginner_friendly');
    expect(select).toContain('created_by_id');
    expect(select).toContain(
      'creator:users!game_sessions_created_by_id_fkey(nickname)',
    );
    expect(select).toContain('keyword_scenario:scenarios()');
    expect(select).toContain('system:scenario_systems!inner(name,color)');
    expect(query?.get('keyword_scenario.name')).toBeNull();
    expect(query?.get('or')).toBeNull();
  });

  it('セッション名・募集文・シナリオ名の部分一致をORにし、システム条件と併用できる', async () => {
    const requests = mockPublicSearch();

    const result = await searchPublicSessions({
      scenarioName: '港町',
      systemIds: ['system-1'],
    });

    expect(result.success).toBe(true);
    const query = requests[0]?.searchParams;
    expect(query?.get('select')).toContain('keyword_scenario:scenarios()');
    expect(query?.get('scenario.scenario_system_id')).toBe('in.(system-1)');
    expect(query?.get('keyword_scenario.name')).toBe('ilike.%港町%');
    expect(query?.get('or')).toBe(
      '(session_name.ilike."%港町%",session_description.ilike."%港町%",keyword_scenario.not.is.null)',
    );
  });

  it('ワイルドカードとORの区切り文字をキーワードの一部として扱う', async () => {
    const requests = mockPublicSearch();

    await searchPublicSessions({ scenarioName: '100%_,"(a.b)\\' });

    const query = requests[0]?.searchParams;
    expect(query?.get('keyword_scenario.name')).toBe(
      String.raw`ilike.%100\%\_,"(a.b)\\%`,
    );
    const pattern = String.raw`"%100\\%\\_,\"(a.b)\\\\%"`;
    expect(query?.get('or')).toBe(
      `(session_name.ilike.${pattern},session_description.ilike.${pattern},keyword_scenario.not.is.null)`,
    );
  });

  it('アスタリスクをワイルドカードとして展開しない', async () => {
    const requests = mockPublicSearch();

    await searchPublicSessions({ scenarioName: '星*月' });

    const query = requests[0]?.searchParams;
    expect(query?.get('keyword_scenario.name')).toBe(String.raw`imatch.星\*月`);
    expect(query?.get('or')).toBe(
      String.raw`(session_name.imatch."星\\*月",session_description.imatch."星\\*月",keyword_scenario.not.is.null)`,
    );
  });

  it.each([
    ['date_asc', 'schedule_date.asc.nullslast,game_session_id.asc'],
    ['created_desc', 'created_at.desc,game_session_id.asc'],
    [
      'seats_desc',
      'remaining_seat_count.desc,created_at.desc,game_session_id.asc',
    ],
  ] as const)('%s の順に全件を並べてから、指定したページを切り出す', async (sort, order) => {
    const requests = mockPublicSearch();

    await searchPublicSessions({}, sort, 5, 10);

    const query = requests[0]?.searchParams;
    expect(query?.get('order')).toBe(order);
    expect(query?.get('offset')).toBe('10');
    expect(query?.get('limit')).toBe('5');
  });
});
