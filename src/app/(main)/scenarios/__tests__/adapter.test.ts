import { afterEach, describe, expect, it, vi } from 'vitest';

import { withScenarioFavorites } from '../adapter';

import { createDbClient } from '@/lib/supabase/server';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: logError }) }));

const scenarios = [
  { scenarioId: 'scenario-1', name: '最初のシナリオ' },
  { scenarioId: 'scenario-2', name: '次のシナリオ' },
];

const mockDbFetch = (response: Response) => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(response);
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://supabase.example.test', 'test-key', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch },
    }),
  );
  return fetch;
};

afterEach(() => {
  vi.mocked(createDbClient).mockReset();
  logError.mockClear();
});

describe('withScenarioFavorites', () => {
  it('シナリオ ID が空なら DB に問い合わせない', async () => {
    expect(await withScenarioFavorites([], 'viewer')).toEqual([]);
    expect(createDbClient).not.toHaveBeenCalled();
  });

  it('未ログインでは DB に問い合わせず、すべて未登録として返す', async () => {
    expect(await withScenarioFavorites(scenarios, null)).toEqual(
      scenarios.map((scenario) => ({ ...scenario, isFavorite: false })),
    );
    expect(createDbClient).not.toHaveBeenCalled();
  });

  it('ユーザーと対象 ID で絞り込み、お気に入り状態を付与する', async () => {
    const fetch = mockDbFetch(Response.json([{ scenario_id: 'scenario-2' }]));

    expect(await withScenarioFavorites(scenarios, 'viewer')).toEqual(
      scenarios.map((scenario) => ({
        ...scenario,
        isFavorite: scenario.scenarioId === 'scenario-2',
      })),
    );

    expect(fetch).toHaveBeenCalledTimes(1);
    const { pathname, searchParams } = new URL(
      String(fetch.mock.calls[0]?.[0]),
    );
    expect(pathname).toBe('/rest/v1/user_scenario_preferences');
    expect(searchParams.get('select')).toBe('scenario_id');
    expect(searchParams.get('user_id')).toBe('eq.viewer');
    expect(searchParams.get('is_like')).toBe('eq.true');
    expect(searchParams.get('scenario_id')).toBe('in.(scenario-1,scenario-2)');
  });

  it(
    '取得に失敗した場合はエラーを記録し、未登録にせず「確認できなかった」として返す',
    { meta: { criteria: ['scenarios.browse.error.favorite-state#unknown'] } },
    async () => {
      mockDbFetch(Response.json({ message: '取得に失敗' }, { status: 500 }));

      expect(await withScenarioFavorites(scenarios, 'viewer')).toEqual(
        scenarios.map((scenario) => ({ ...scenario, isFavorite: null })),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.any(Array),
        new Error('取得に失敗'),
      );
    },
  );
});
