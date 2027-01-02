import { afterEach, expect, it, vi } from 'vitest';

import { getScenarioSessions } from '../adapter';

import { createDbClient } from '@/lib/supabase/server';

import type { Database } from '@/db/types';

// 問い合わせは実 SDK で組み立て、応答だけを固定する。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

afterEach(() => {
  vi.mocked(createDbClient).mockReset();
});

const mockSessions = (rows: Record<string, unknown>[]) => {
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://supabase.example.test', 'test-key', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: async () => Response.json(rows) },
    }),
  );
};

it('関連セッションの日程は、DB の日時を日本時間に直して返す', async () => {
  const row = (id: string, dates: Record<string, string | null>) => ({
    game_session_id: id,
    session_name: id,
    session_phase: 'RECRUITING',
    max_participant_count: 4,
    remaining_seat_count: 2,
    participants: [],
    viewer: [],
    ...dates,
  });
  mockSessions([
    row('確定', {
      schedule_date: '2027-01-10T11:00:00+00:00',
      scheduled_at: '2027-01-01T11:00:00+00:00',
    }),
    row('作成時の日時だけ', {
      schedule_date: null,
      scheduled_at: '2027-01-10T15:30:00+00:00',
    }),
    row('未定', { schedule_date: null, scheduled_at: null }),
  ]);

  const result = await getScenarioSessions('scenario', null);

  if (!result.success) throw result.error;
  expect(result.data.map(({ schedule }) => schedule)).toEqual([
    { date: '2027-01-10', startTime: '20:00', endTime: null, endDate: null },
    { date: '2027-01-11', startTime: '00:30', endTime: null, endDate: null },
    null,
  ]);
});

it('関連セッションの人数は、定員があれば残りの席から、無ければ確定した GM と PL から数える', async () => {
  const participant = (type: string, status: string) => ({
    participant_type: type,
    participant_status: status,
    user: { user_id: `${type}-${status}`, nickname: type, image: null },
  });
  const row = (id: string, max: number, remaining: number) => ({
    game_session_id: id,
    session_name: id,
    session_phase: 'RECRUITING',
    max_participant_count: max,
    remaining_seat_count: remaining,
    schedule_date: null,
    scheduled_at: null,
    participants: [
      participant('KEEPER', 'CONFIRMED'),
      participant('PLAYER', 'CONFIRMED'),
      participant('PLAYER', 'PENDING'),
      participant('SPECTATOR', 'CONFIRMED'),
    ],
    viewer: [],
  });
  mockSessions([row('定員5人', 5, 2), row('定員なし', 0, 0)]);

  expect(await getScenarioSessions('scenario', null)).toMatchObject({
    success: true,
    data: [
      { participantCount: 3, maxParticipantCount: 5 },
      { participantCount: 2, maxParticipantCount: null },
    ],
  });
});

it('関連セッションの GM が退会しているときは、名前の代わりに「退会した利用者」を返す', async () => {
  mockSessions([
    {
      game_session_id: 'session',
      session_name: '深海卓',
      session_phase: 'COMPLETED',
      max_participant_count: 4,
      remaining_seat_count: 2,
      schedule_date: null,
      scheduled_at: null,
      participants: [
        {
          user_id: 'withdrawn-keeper',
          participant_type: 'KEEPER',
          participant_status: 'CONFIRMED',
          user: null,
        },
      ],
      viewer: [],
    },
  ]);

  expect(await getScenarioSessions('scenario', null)).toMatchObject({
    success: true,
    data: [
      {
        keeper: {
          userId: 'withdrawn-keeper',
          nickname: '退会した利用者',
          image: null,
        },
      },
    ],
  });
});
