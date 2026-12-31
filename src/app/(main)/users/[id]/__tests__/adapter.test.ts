import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getCompletedPlays,
  getHostedRecruitments,
  getUserByPageId,
  getUserPlayRecords,
  getUserReviews,
} from '../adapter';
import { getUserViewModel } from '../viewModel';

import { searchPublicSessions } from '@/app/(main)/sessions/adapter';
import * as supabaseServer from '@/lib/supabase/server';
import { ok } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient: createSupabaseClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({ error: logError }),
}));

const userId = 'user-1';

const mockDb = (respond: (url: URL) => Response) => {
  const requests: URL[] = [];
  const fetch: typeof globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    requests.push(url);
    return respond(url);
  };

  const supabase = createSupabaseClient<Database>(
    'https://supabase.test',
    'test-key',
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch },
    },
  );
  vi.spyOn(supabaseServer, 'createDbClient').mockResolvedValue(supabase);
  vi.spyOn(supabaseServer, 'createClient').mockResolvedValue(supabase);
  return requests;
};

afterEach(() => {
  vi.restoreAllMocks();
  logError.mockClear();
});

const makeSession = (id: string) => ({
  game_session_id: id,
  session_name: '港町の調査',
  session_phase: 'COMPLETED',
  keeper_id: 'another-user',
  schedule_date: '2026-11-01T12:00:00+00:00',
  scheduled_at: null,
  scenario: {
    scenario_id: 'scenario-1',
    name: '霧に沈む街',
    system: { name: 'クトゥルフ神話TRPG' },
  },
  participants: [],
  schedule_blocks: [],
});

describe('getUserPlayRecords', () => {
  it('主催または参加した完了・中止の記録を取り、役割と所要時間を返す', async () => {
    const blocks = [
      { start_at: '2026-11-01T12:00:00Z', end_at: '2026-11-01T13:00:00Z' },
      { start_at: '2026-11-02T12:00:00Z', end_at: '2026-11-02T14:00:00Z' },
    ];
    const user = { nickname: 'テストユーザー', image: 'avatar.png' };
    const requests = mockDb(({ searchParams }) =>
      Response.json(
        searchParams.get('schedule_date') === 'is.null'
          ? [
              {
                ...makeSession('spectator'),
                schedule_date: null,
                scheduled_at: '2026-11-03T12:00:00+00:00',
                scenario: null,
                participants: [
                  { user_id: userId, participant_type: 'SPECTATOR', user },
                ],
              },
            ]
          : [
              {
                ...makeSession('cancelled'),
                session_phase: 'CANCELLED',
                schedule_date: '2026-11-02T12:00:00+00:00',
                participants: [
                  { user_id: userId, participant_type: 'PLAYER', user },
                ],
                schedule_blocks: blocks,
              },
              {
                ...makeSession('host'),
                keeper_id: userId,
                participants: [
                  { user_id: 'another-user', participant_type: 'PLAYER', user },
                ],
                schedule_blocks: blocks,
              },
              {
                ...makeSession('keeper-participant'),
                schedule_date: '2026-10-31T12:00:00+00:00',
                participants: [
                  { user_id: userId, participant_type: 'KEEPER', user },
                ],
              },
            ],
      ),
    );

    expect(await getUserPlayRecords(userId)).toMatchObject({
      success: true,
      data: {
        isLimited: false,
        records: [
          {
            gameSessionId: 'spectator',
            startsAt: '2026-11-03T12:00:00+00:00',
            scenario: null,
            role: '観戦',
            durationMinutes: null,
          },
          {
            gameSessionId: 'cancelled',
            sessionPhase: 'CANCELLED',
            role: 'PL',
            durationMinutes: null,
          },
          {
            gameSessionId: 'host',
            role: 'GM',
            scenario: {
              scenarioId: 'scenario-1',
              name: '霧に沈む街',
              systemName: 'クトゥルフ神話TRPG',
            },
            durationMinutes: 180,
            participants: [
              {
                userId: 'another-user',
                nickname: user.nickname,
                image: user.image,
              },
            ],
          },
          {
            gameSessionId: 'keeper-participant',
            role: 'GM',
            durationMinutes: null,
          },
        ],
      },
    });
    expect(requests).toHaveLength(2);
    for (const { pathname, searchParams } of requests) {
      expect(pathname).toBe('/rest/v1/game_sessions');
      expect(searchParams.get('or')).toBe(
        '(keeper_id.eq."user-1",profile_participant.not.is.null)',
      );
      expect(searchParams.get('profile_participant.user_id')).toBe('eq.user-1');
      // 辞退・未確定の参加は記録にも参加者の顔にも入れない
      expect(searchParams.get('profile_participant.participant_status')).toBe(
        'eq.CONFIRMED',
      );
      expect(searchParams.get('participants.participant_status')).toBe(
        'eq.CONFIRMED',
      );
      expect(searchParams.get('session_phase')).toBe(
        'in.(COMPLETED,CANCELLED)',
      );
      expect(searchParams.has('visibility')).toBe(false);
      expect(searchParams.get('limit')).toBe('101');
    }
  });

  it('確定と初期の開催日時を合わせて最新100件まで返す', async () => {
    mockDb(({ searchParams }) =>
      Response.json(
        searchParams.get('schedule_date') === 'is.null'
          ? [
              {
                ...makeSession('newest'),
                schedule_date: null,
                scheduled_at: '2026-11-02T12:00:00+00:00',
              },
            ]
          : Array.from({ length: 100 }, (_, index) =>
              makeSession(`confirmed-${String(index).padStart(3, '0')}`),
            ),
      ),
    );

    const result = await getUserPlayRecords(userId);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.isLimited).toBe(true);
    const { records } = result.data;
    expect(records).toHaveLength(100);
    expect(records[0]?.gameSessionId).toBe('newest');
    expect(records.at(-1)?.gameSessionId).toBe('confirmed-098');
  });
});

describe('getCompletedPlays', () => {
  it('1回の上限を超える分も、続きを読んで全部返す', async () => {
    const play = {
      keeper_id: 'another-user',
      scenario: { system: { name: 'エモクロアTRPG' } },
      profile_participant: [{ participant_type: 'PLAYER' }],
    };
    const requests = mockDb(({ searchParams }) =>
      Response.json(
        searchParams.get('offset') === '0'
          ? Array.from({ length: 1000 }, () => play)
          : [
              { ...play, keeper_id: userId, profile_participant: [] },
              {
                ...play,
                scenario: null,
                profile_participant: [{ participant_type: 'SPECTATOR' }],
              },
            ],
      ),
    );

    const result = await getCompletedPlays(userId);

    expect(result.success && result.data.length).toBe(1002);
    expect(result.success && result.data.slice(-3)).toEqual([
      { role: 'PL', systemName: 'エモクロアTRPG' },
      { role: 'GM', systemName: 'エモクロアTRPG' },
      { role: '観戦', systemName: null },
    ]);
    expect(
      requests.map(({ searchParams }) => searchParams.get('offset')),
    ).toEqual(['0', '1000']);
  });
});

describe('getHostedRecruitments', () => {
  const mockPublicSearch = () =>
    mockDb(({ pathname }) => {
      if (pathname === '/rest/v1/game_sessions') {
        return Response.json(
          [
            {
              ...makeSession('recruiting'),
              session_phase: 'RECRUITING',
              session_description: '参加者募集中',
              created_by_id: userId,
              creator: { nickname: 'テストユーザー' },
              scenario_id: null,
              scenario: null,
              created_at: '2026-11-01T00:00:00Z',
              max_participant_count: 4,
              remaining_seat_count: 3,
            },
          ],
          { headers: { 'content-range': '0-0/1' } },
        );
      }
      return Response.json([]);
    });

  it('本人が GM の募集を、シナリオ未登録とフォロワーのみも含めて取得する', async () => {
    const requests = mockPublicSearch();

    expect(await getHostedRecruitments(userId)).toMatchObject({
      success: true,
      data: [
        {
          gameSessionId: 'recruiting',
          sessionDescription: '参加者募集中',
          organizerName: 'テストユーザー',
          isKeeperUndecided: true,
          sessionPhase: 'RECRUITING',
          participantCount: 1,
        },
      ],
    });
    const query = requests[0]?.searchParams;
    expect(query?.get('or')).toBe(
      '(keeper_id.eq."user-1",keeper_participant.not.is.null)',
    );
    expect(query?.get('keeper_participant.user_id')).toBe('eq.user-1');
    expect(query?.get('created_by_id')).toBeNull();
    expect(query?.get('visibility')).toBe('in.(PUBLIC,FOLLOWERS_ONLY)');
    expect(query?.get('session_phase')).toBe('in.(RECRUITING,PREPARATION)');
    expect(query?.get('select')).toContain('scenario:scenarios(');
  });

  it('募集検索は公開のセッションだけを取得する', async () => {
    const requests = mockPublicSearch();

    await searchPublicSessions({});

    const query = requests[0]?.searchParams;
    expect(query?.has('or')).toBe(false);
    expect(query?.has('keeper_participant.user_id')).toBe(false);
    expect(query?.get('visibility')).toBe('in.(PUBLIC)');
    expect(query?.get('select')).toContain('scenario:scenarios!inner(');
  });
});

describe('getUserReviews', () => {
  it('新しいレビューから順に、シナリオ・開催日時・役割を返す', async () => {
    const review = {
      user_id: userId,
      scenario_id: 'scenario-1',
      rating: 4,
      open_comment: '感想',
      spoiler_comment: 'ネタバレ',
      scenario: { scenario_id: 'scenario-1', name: '霧に沈む街' },
    };
    const requests = mockDb(() =>
      Response.json([
        {
          ...review,
          user_review_id: 'newer',
          session: {
            keeper_id: userId,
            schedule_date: '2026-11-09T12:00:00+00:00',
            scheduled_at: null,
          },
        },
        { ...review, user_review_id: 'older', session: null },
      ]),
    );

    expect(await getUserReviews(userId)).toMatchObject({
      success: true,
      data: [
        {
          userReviewId: 'newer',
          scenario: { scenarioId: 'scenario-1', name: '霧に沈む街' },
          session: { keeperId: userId, startsAt: '2026-11-09T12:00:00+00:00' },
          rating: 4,
          openComment: '感想',
          spoilerComment: 'ネタバレ',
          role: 'GM',
        },
        { userReviewId: 'older', session: null, role: null },
      ],
    });
    const query = requests[0]?.searchParams;
    expect(query?.get('user_id')).toBe('eq.user-1');
    expect(query?.get('order')).toBe('created_at.desc,user_review_id.asc');
  });
});

describe('ユーザー詳細データの空と取得失敗', () => {
  /** 利用者は URL の「@」とユーザーIDで、ほかは内部の ID で引く。どちらの関数にも同じ値を渡す */
  const target = '@shiori_gm';
  it.each([
    [getUserPlayRecords, { records: [], isLimited: false }],
    [getCompletedPlays, []],
    [getHostedRecruitments, []],
    [getUserReviews, []],
    [getUserByPageId, null],
  ] as const)('%p は該当データがなければ空で成功する', async (getData, empty) => {
    mockDb(() => Response.json([]));

    expect(await getData(target)).toEqual(ok(empty));
    expect(logError).not.toHaveBeenCalled();
  });

  it.each([
    [getUserPlayRecords, 'プレイ記録'],
    [getCompletedPlays, '完了したセッション'],
    [getHostedRecruitments, '主催中の募集'],
    [getUserReviews, 'レビュー'],
    [getUserByPageId, 'ユーザー'],
  ] as const)('%p はDBエラー時に記録し固定文言を返す', async (getData, subject) => {
    mockDb(() =>
      Response.json({ message: 'internal database error' }, { status: 400 }),
    );

    const result = await getData(target);

    expect(result).toMatchObject({
      success: false,
      error: { message: `${subject}を取得できませんでした` },
    });
    // LogTape のタグ付きテンプレートなので、文字列の部分・ID・エラーの順で渡る
    expect(logError).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.stringMatching(
          new RegExp(`^${subject}の取得に失敗しました（(?:userId|pageId): $`),
        ),
      ]),
      target,
      expect.anything(),
    );
  });
});

describe('getUserViewModel', () => {
  it('対象ユーザーが見つからないときは成功のnullを返す', async () => {
    mockDb(() => Response.json([]));

    expect(await getUserViewModel('@shiori_gm')).toEqual(ok(null));
  });
});
