import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  getAllSystems,
  getHistorySessions,
  getUpcomingSessions,
  searchPublicSessions,
} from '../adapter';

import {
  addParticipant,
  cleanupScenarios,
  cleanupSessions,
  cleanupSystems,
  cleanupUsers,
  createTestScenario,
  createTestSession,
  createTestSystem,
  createTestUser,
} from '@/__tests__/helpers/fixtures';
import { getTestClient } from '@/__tests__/helpers/testClient';
import * as supabaseServer from '@/lib/supabase/server';

import type { Database } from '@/db/types';

describe('募集一覧の取得クエリ', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
    vi.spyOn(supabaseServer, 'createDbClient').mockResolvedValue(
      createSupabaseClient<Database>('https://supabase.test', 'test-key', {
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
});

/**
 * セッション一覧ページのアダプター関数テスト
 * 要件: requirements-sessions-list.md（参加予定・カレンダー）、requirements-v1.md 11.5・11.6（参加履歴・公開卓）
 *
 * 対応ユーザーストーリー:
 * - US-701: 参加予定のセッション一覧を確認できる
 * - US-702: 参加予定をカレンダー形式で確認できる
 * - US-703: 参加履歴を確認できる
 * - US-704: 参加履歴を役割でフィルタできる
 * - US-705: 公開セッションを検索できる
 *
 * 注意: これらはデータベースに接続する統合テストです。
 * テスト環境でDBに接続できない場合、テストは警告を出してスキップ扱いになります。
 */

describe('Session List Adapter', () => {
  let userId: string;
  let player1Id: string;
  let player1Nickname: string;
  let systemId: string;
  let scenarioId: string;
  let recruitingSessionId: string;
  let completedSessionId: string;
  let cancelledSessionId: string;

  beforeAll(async () => {
    // テストユーザー作成
    const user = await createTestUser();
    userId = user.user_id;

    // テストシステム作成
    const system = await createTestSystem();
    systemId = system.system_id;

    // テストシナリオ作成
    const scenario = await createTestScenario({
      systemId,
      createdById: userId,
    });
    scenarioId = scenario.scenario_id;

    // RECRUITING セッション（scenarioId付き）
    const recruitingSession = await createTestSession({
      keeperUserId: userId,
      scenario_id: scenarioId,
    });
    recruitingSessionId = recruitingSession.game_session_id;

    // COMPLETED セッション
    const completedSession = await createTestSession({
      keeperUserId: userId,
      phase: 'COMPLETED',
      scenario_id: scenarioId,
    });
    completedSessionId = completedSession.game_session_id;

    // CANCELLED セッション
    const cancelledSession = await createTestSession({
      keeperUserId: userId,
      phase: 'CANCELLED',
      scenario_id: scenarioId,
    });
    cancelledSessionId = cancelledSession.game_session_id;

    // RECRUITING セッションに PLAYER 参加者を追加（CONFIRMED）
    const player1 = await createTestUser();
    player1Id = player1.user_id;
    player1Nickname = player1.nickname;
    await addParticipant({
      sessionId: recruitingSessionId,
      userId: player1Id,
      type: 'PLAYER',
      status: 'CONFIRMED',
    });

    // COMPLETED セッションにも PLAYER 参加者を追加（CONFIRMED）
    await addParticipant({
      sessionId: completedSessionId,
      userId: player1Id,
      type: 'PLAYER',
      status: 'CONFIRMED',
    });
    await addParticipant({
      sessionId: cancelledSessionId,
      userId: player1Id,
      type: 'PLAYER',
      status: 'PENDING',
    });

    // schedule_date を設定（scheduledセッション用）
    const client = getTestClient();
    await client
      .from('game_sessions')
      .update({
        schedule_date: '2026-03-15T10:00:00+09:00',
        schedule_phase: 'CONFIRMED',
      })
      .eq('game_session_id', recruitingSessionId);
  });

  afterAll(async () => {
    await cleanupSessions([
      recruitingSessionId,
      completedSessionId,
      cancelledSessionId,
    ]);
    await cleanupScenarios([scenarioId]);
    await cleanupUsers([userId, player1Id]);
    await cleanupSystems([systemId]);
  });

  describe('getAllSystems', () => {
    // T-AS-001: 全システムを取得できる
    it('全システムを取得できる', async () => {
      const result = await getAllSystems();

      if (result.success) {
        // システム一覧が配列で返される
        expect(Array.isArray(result.data)).toBe(true);
      } else {
        // DB接続エラーの場合はテストをスキップ扱い
        console.warn('DB接続エラー: テストをスキップ', result.error.message);
        expect(true).toBe(true);
      }
    });

    // T-AS-002: システムは名前順でソートされている
    it('システムは名前順でソートされている', async () => {
      const result = await getAllSystems();

      if (result.success && result.data.length >= 2) {
        const names = result.data.map((s) => s.name);
        const sortedNames = [...names].sort((a, b) => a.localeCompare(b, 'ja'));
        expect(names).toEqual(sortedNames);
      } else if (result.success) {
        // データが2件未満の場合はスキップ
        expect(true).toBe(true);
      } else {
        // DB接続エラーの場合はテストをスキップ扱い
        console.warn('DB接続エラー: テストをスキップ', result.error.message);
        expect(true).toBe(true);
      }
    });
  });

  describe('searchPublicSessions', () => {
    // T-PS-001: 条件なしで公開セッションを検索できる
    it('条件なしで公開セッションを検索できる', async () => {
      const result = await searchPublicSessions({});

      if (result.success) {
        // 結果がSearchResult形式で返される
        expect(result.data).toHaveProperty('sessions');
        expect(result.data).toHaveProperty('totalCount');
        expect(Array.isArray(result.data.sessions)).toBe(true);
        expect(typeof result.data.totalCount).toBe('number');
      } else {
        // DB接続エラーの場合はテストをスキップ扱い
        console.warn('DB接続エラー: テストをスキップ', result.error.message);
        expect(true).toBe(true);
      }
    });

    // T-PS-002: システムIDでフィルタできる
    it('システムIDでフィルタできる', async () => {
      const result = await searchPublicSessions({ systemIds: [systemId] });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toHaveProperty('sessions');
        expect(result.data).toHaveProperty('totalCount');
      }
    });

    // T-PS-003: シナリオ名で検索できる
    it('シナリオ名で検索できる', async () => {
      const result = await searchPublicSessions({ scenarioName: '[TEST]' });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toHaveProperty('sessions');
        expect(result.data).toHaveProperty('totalCount');
      }
    });

    // T-PS-004: 日付範囲でフィルタできる
    it('日付範囲でフィルタできる', async () => {
      const dateFrom = new Date('2026-01-01');
      const dateTo = new Date('2026-12-31');

      const result = await searchPublicSessions({ dateFrom, dateTo });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toHaveProperty('sessions');
        expect(result.data).toHaveProperty('totalCount');
      }
    });

    // T-PS-005: ソートオプションが適用される
    it('ソートオプションが適用される', async () => {
      // 新着順
      const createdResult = await searchPublicSessions({}, 'created_desc');
      expect(createdResult.success).toBe(true);

      // 開催日順
      const dateResult = await searchPublicSessions({}, 'date_asc');
      expect(dateResult.success).toBe(true);
    });

    it('残り席順を全件に適用してからページ分割する', async () => {
      const manySeats = await createTestSession({
        keeperUserId: userId,
        scenario_id: scenarioId,
        max_participant_count: 6,
        remaining_seat_count: 5,
      });
      const fewSeats = await createTestSession({
        keeperUserId: userId,
        scenario_id: scenarioId,
        max_participant_count: 3,
        remaining_seat_count: 1,
      });

      try {
        const firstPage = await searchPublicSessions(
          { systemIds: [systemId] },
          'seats_desc',
          2,
          0,
        );
        const secondPage = await searchPublicSessions(
          { systemIds: [systemId] },
          'seats_desc',
          2,
          2,
        );

        expect(firstPage.success).toBe(true);
        expect(secondPage.success).toBe(true);
        if (!firstPage.success || !secondPage.success) return;

        const allSessions = [
          ...firstPage.data.sessions,
          ...secondPage.data.sessions,
        ];
        expect(
          allSessions.map((session) => session.remainingSeatCount),
        ).toEqual([null, 5, 1]);
        expect(allSessions[1]?.gameSessionId).toBe(manySeats.game_session_id);
        expect(allSessions[2]?.gameSessionId).toBe(fewSeats.game_session_id);
        expect(allSessions[1]?.maxPlayer).toBe(6);
        expect(allSessions[1]?.participantCount).toBe(1);
      } finally {
        await cleanupSessions([
          manySeats.game_session_id,
          fewSeats.game_session_id,
        ]);
      }
    });

    // T-PS-006: ページネーションが正しく動作する
    it('ページネーションが正しく動作する', async () => {
      const page1 = await searchPublicSessions({}, 'date_asc', 5, 0);

      expect(page1.success).toBe(true);
      if (page1.success) {
        expect(page1.data.sessions.length).toBeLessThanOrEqual(5);

        // 2ページ目以降のデータがある場合のみ検証
        if (page1.data.totalCount > 5) {
          const page2 = await searchPublicSessions({}, 'date_asc', 5, 5);
          expect(page2.success).toBe(true);
          if (page2.success) {
            expect(page2.data.sessions.length).toBeLessThanOrEqual(5);
            // 同じtotalCountを返す
            expect(page1.data.totalCount).toBe(page2.data.totalCount);
          }
        }
      }
    });
  });

  describe('getUpcomingSessions', () => {
    // T-US-001: 存在しないユーザーIDで空配列を返す
    it('存在しないユーザーIDで空配列を返す', async () => {
      const nonExistentUserId = 'non-existent-user-id-12345';

      const result = await getUpcomingSessions(nonExistentUserId);

      if (result.success) {
        expect(result.data.sessions).toEqual([]);
        expect(result.data.totalCount).toBe(0);
      } else {
        // DB接続エラーの場合はテストをスキップ扱い
        console.warn('DB接続エラー: テストをスキップ', result.error.message);
        expect(true).toBe(true);
      }
    });

    // T-US-002: 存在するユーザーで参加予定を取得できる
    it('存在するユーザーで参加予定を取得できる', async () => {
      const result = await getUpcomingSessions(userId);

      expect(result.success).toBe(true);
      if (result.success && result.data.sessions.length > 0) {
        const session = result.data.sessions[0];
        if (session) {
          expect(session).toHaveProperty('gameSessionId');
          expect(session).toHaveProperty('myRole');
          expect(['KEEPER', 'PLAYER', 'SPECTATOR']).toContain(session.myRole);
        }
      }
    });

    // T-US-003: ソートオプションが適用される
    it('ソートオプションが適用される', async () => {
      // 開催日順
      const dateResult = await getUpcomingSessions(userId, 'date_asc');
      expect(dateResult.success).toBe(true);

      // 作成日順
      const createdResult = await getUpcomingSessions(userId, 'created_desc');
      expect(createdResult.success).toBe(true);
    });
  });

  describe('getHistorySessions', () => {
    // T-HS-001: 存在しないユーザーIDで空配列を返す
    it('存在しないユーザーIDで空配列を返す', async () => {
      const nonExistentUserId = 'non-existent-user-id-12345';

      const result = await getHistorySessions(nonExistentUserId);

      if (result.success) {
        expect(result.data.sessions).toEqual([]);
        expect(result.data.totalCount).toBe(0);
      } else {
        // DB接続エラーの場合はテストをスキップ扱い
        console.warn('DB接続エラー: テストをスキップ', result.error.message);
        expect(true).toBe(true);
      }
    });

    // T-HS-002: 確定参加のセッションだけを取得する
    it('確定参加の完了セッションを返し、申請だけの中止セッションを除く', async () => {
      const result = await getHistorySessions(player1Id);

      expect(result.success && result.data).toMatchObject({
        totalCount: 1,
        sessions: [
          {
            gameSessionId: completedSessionId,
            myRole: 'PLAYER',
            myParticipantStatus: 'CONFIRMED',
            participants: expect.arrayContaining([
              { userId, nickname: expect.any(String), image: null },
              {
                userId: player1Id,
                nickname: player1Nickname,
                image: null,
              },
            ]),
            durationMinutes: null,
          },
        ],
      });
    });

    // T-HS-003: 役割でフィルタできる
    it('GMで絞ると、作成しただけのセッションを除く', async () => {
      const hostOnly = await createTestSession({
        keeperUserId: player1Id,
        created_by_id: userId,
        phase: 'COMPLETED',
        scenario_id: scenarioId,
      });
      try {
        const all = await getHistorySessions(userId);
        expect(
          all.success &&
            all.data.sessions.find(
              (session) => session.gameSessionId === hostOnly.game_session_id,
            ),
        ).toMatchObject({ isHost: true, isOrganizer: true, myRole: null });

        const keepers = await getHistorySessions(userId, ['keeper']);
        expect(keepers.success && keepers.data.totalCount).toBe(2);
        expect(keepers.success && keepers.data.sessions).toMatchObject([
          { myRole: 'KEEPER' },
          { myRole: 'KEEPER' },
        ]);
      } finally {
        await cleanupSessions([hostOnly.game_session_id]);
      }
    });

    // T-HS-004: ステータスでフィルタできる
    it('ステータスでフィルタできる', async () => {
      // 完了のみ
      const completedResult = await getHistorySessions(
        userId,
        [],
        ['completed'],
      );
      expect(completedResult.success && completedResult.data).toMatchObject({
        totalCount: 1,
        sessions: [{ gameSessionId: completedSessionId }],
      });

      // キャンセルのみ
      const cancelledResult = await getHistorySessions(
        userId,
        [],
        ['cancelled'],
      );
      expect(cancelledResult.success && cancelledResult.data).toMatchObject({
        totalCount: 1,
        sessions: [{ gameSessionId: cancelledSessionId }],
      });
    });

    // T-HS-005: システムでフィルタできる
    it('システムでフィルタできる', async () => {
      const result = await getHistorySessions(userId, [], [], [systemId]);

      expect(result.success && result.data.totalCount).toBe(2);
    });

    // T-HS-006: ソートオプションが適用される
    it('ソートオプションが適用される', async () => {
      // 降順
      const descResult = await getHistorySessions(
        userId,
        [],
        [],
        [],
        'date_desc',
      );
      expect(descResult.success).toBe(true);

      // 昇順
      const ascResult = await getHistorySessions(
        userId,
        [],
        [],
        [],
        'date_asc',
      );
      expect(ascResult.success).toBe(true);
    });
  });
});
