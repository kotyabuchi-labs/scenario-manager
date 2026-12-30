import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getAllSystems,
  getAllTags,
  searchScenarios,
  withScenarioFavorites,
} from '../adapter';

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

  it('取得に失敗した場合はエラーを記録し、未登録にせず「確認できなかった」として返す', async () => {
    mockDbFetch(Response.json({ message: '取得に失敗' }, { status: 500 }));

    expect(await withScenarioFavorites(scenarios, 'viewer')).toEqual(
      scenarios.map((scenario) => ({ ...scenario, isFavorite: null })),
    );
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      expect.any(Array),
      new Error('取得に失敗'),
    );
  });
});

describe('searchScenarios', () => {
  it('登録に無い名前だけで絞ったときは、DB に問い合わせず0件を返す', async () => {
    expect(await searchScenarios({ hasUnmatched: true })).toEqual({
      success: true,
      data: { scenarios: [], totalCount: 0 },
    });
    expect(createDbClient).not.toHaveBeenCalled();
  });

  it('空白だけの条件を除いて問い合わせ、指定したページと全体の件数を返す', async () => {
    const fetch = mockDbFetch(
      Response.json([{ scenario_id: 'scenario-1' }], {
        headers: { 'content-range': '20-20/41' },
      }),
    );

    expect(
      await searchScenarios(
        { scenarioName: ' 霧 ', authorName: '  ', systemIds: [' '] },
        'newest',
        20,
        20,
      ),
    ).toEqual({
      success: true,
      data: { scenarios: [{ scenarioId: 'scenario-1' }], totalCount: 41 },
    });

    const [url, request] = fetch.mock.calls[0] ?? [];
    expect(JSON.parse(String(request?.body))).toEqual({ p_name: '霧' });
    const { searchParams } = new URL(String(url));
    expect(searchParams.get('offset')).toBe('20');
    expect(searchParams.get('limit')).toBe('20');
  });
});

describe('システムとタグの一覧', () => {
  it.each([
    {
      load: getAllSystems,
      table: 'scenario_systems',
      row: { system_id: 'a', name: '名前' },
      loaded: { systemId: 'a', name: '名前' },
    },
    {
      load: getAllTags,
      table: 'tags',
      row: { tag_id: 'a', name: '名前' },
      loaded: { tagId: 'a', name: '名前' },
    },
  ])('$table を名前の順に取得し、取得できなければ0件ではなく失敗を返す', async ({
    load,
    table,
    row,
    loaded,
  }) => {
    const fetch = mockDbFetch(Response.json([row]));

    expect(await load()).toEqual({ success: true, data: [loaded] });
    const { pathname, searchParams } = new URL(
      String(fetch.mock.calls[0]?.[0]),
    );
    expect(pathname).toBe(`/rest/v1/${table}`);
    expect(searchParams.get('order')).toBe('name.asc');

    mockDbFetch(Response.json({ message: '取得に失敗' }, { status: 500 }));
    expect(await load()).toEqual({
      success: false,
      error: new Error('取得に失敗'),
    });
  });
});
