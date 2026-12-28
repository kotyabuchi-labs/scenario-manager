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
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://supabase.example.test', 'test-key', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async () =>
          Response.json([
            row('確定', {
              schedule_date: '2027-01-10T11:00:00+00:00',
              scheduled_at: '2027-01-01T11:00:00+00:00',
            }),
            row('作成時の日時だけ', {
              schedule_date: null,
              scheduled_at: '2027-01-10T15:30:00+00:00',
            }),
            row('未定', { schedule_date: null, scheduled_at: null }),
          ]),
      },
    }),
  );

  const result = await getScenarioSessions('scenario', null);

  if (!result.success) throw result.error;
  expect(result.data.map(({ schedule }) => schedule)).toEqual([
    { date: '2027-01-10', startTime: '20:00', endTime: null, endDate: null },
    { date: '2027-01-11', startTime: '00:30', endTime: null, endDate: null },
    null,
  ]);
});
