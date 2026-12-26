import { render, screen } from '@testing-library/react';
import { isNil } from 'ramda';
import { expect, it, vi } from 'vitest';

import { searchPublicSessions } from '../sessions/adapter';

import { RecruitmentSessionCard } from '@/components/blocks/RecruitmentSessionCard';
import { createDbClient } from '@/lib/supabase/server';

vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

/** 絞り込みと並び替えはそのまま受け流し、テーブルごとの行を返す Supabase の代わり */
const mockTables = (tables: Record<string, unknown[]>) => {
  const from = (table: string) => {
    const data = tables[table] ?? [];
    const query: object = new Proxy(
      {},
      {
        get: (_target, key) =>
          key === 'then'
            ? (resolve: (result: unknown) => unknown) =>
                resolve({ data, count: data.length, error: null })
            : () => query,
      },
    );
    return query;
  };
  vi.mocked(createDbClient).mockResolvedValue({
    from,
    auth: { getUser: () => Promise.resolve({ data: { user: null } }) },
  } as unknown as Awaited<ReturnType<typeof createDbClient>>);
};

const sessionRow = (keeperId: string | null) => ({
  game_session_id: 'session',
  session_name: '深海卓',
  session_description: '',
  session_phase: 'RECRUITING',
  visibility: 'PUBLIC',
  recruited_player_count: 3,
  is_beginner_friendly: false,
  schedule_date: null,
  schedule_phase: 'ADJUSTING',
  created_by_id: 'creator',
  keeper_id: keeperId,
  creator: { nickname: 'あおい' },
  scenario: null,
  participants: [],
  schedule: [],
});
const keeperRow = (userId: string, nickname: string) => ({
  session_id: 'session',
  user_id: userId,
  user: { nickname },
});

const showCard = async () => {
  const result = await searchPublicSessions({});
  const [session] = result.success ? result.data.sessions : [];
  if (isNil(session)) throw new Error('募集を取得できませんでした');
  return render(<RecruitmentSessionCard session={session} heading="h2" />);
};

it(
  '募集のカードには、GM が決まっていれば GM の名前を、未定なら作成者の名前を出す',
  { meta: { criteria: ['recruitments.card.organizer-name'] } },
  async () => {
    mockTables({
      game_sessions: [sessionRow('keeper')],
      session_participants: [
        keeperRow('another', 'なつき'),
        keeperRow('keeper', 'はるか'),
      ],
    });
    const { unmount } = await showCard();
    expect(screen.getByText('はるか')).toHaveTextContent('GM はるか');
    expect(screen.queryByText('あおい')).toBeNull();
    expect(screen.queryByText('なつき')).toBeNull();
    unmount();

    mockTables({
      game_sessions: [sessionRow(null)],
      session_participants: [],
    });
    await showCard();
    expect(screen.getByText('あおい')).toHaveTextContent('作成者 あおい');
  },
);
